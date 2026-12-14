import type { PoolClient } from 'pg';
import type { Actor } from "../../shared/actor.types";
import { inputError as invalid } from '../../shared/errors';
import { enumValue,inputObject,positiveId,requiredText } from '../../shared/validation/primitives';
import { academicTransaction } from '../academic/academic-transaction.service';
import { ensureOjtSemesterForPeriod } from '../academic/calendar/ojt-semester-link';
import { fingerprint } from '../eligibility/checks/eligibility.service';
import { assertScope } from '../enterprise-access/enterprise-access.service';
import { log,persist,record } from '../ojt-catalog/catalog-record.service';
import { api } from '../ojt-catalog/catalog.mapper';
import { staff } from '../ojt-catalog/staff.policy';
import { eligibleOfficial,registrationRecord } from '../ojt-registration/registrations/registration.service';
import type { Row } from "../ojt-registration/windows/window.types";
import { occupied,refreshSlots } from '../recruitment/capacity/position-capacity.service';
import { assertPublishedPosition } from '../recruitment/recruitment-record.service';
import { assertPostPhase } from '../recruitment/windows/round-policy';
import { studentAdmission } from '../student-portal/admission.service';
import { openRoundCoordinationBlockedReason } from '../qhdn/placements/placement.policy';
import { findLatestPlacementApplication, findPlacementContext, lockLatestStudentCoordination } from '../qhdn/placements/placement.repository';
import { hasPendingJobApplication } from '../students/applications/ojt-application.repository';
import { notifyCoordination } from './coordination-notification.repository';
import { officialInternshipPeriod } from './official-internship-period.repository';
import { createInternshipAssignment,findCoordinationReplay,findCurrentEligibility,findLatestCoordinationId,findMatchingJobApplication,findRegistrationHandoff,hasActiveAssignment,hasAssignmentResult,hasCoordination,hasJobApplication,hasOfficialResult,hasSubmittedEvaluation,lockCoordinationDecision,lockDecisionPosition,saveCoordinationDecision,saveJobApplicationDecision } from './workflow.repository';

const accepted=(value:unknown)=>['ACCEPTED','ACCEPT','APPROVED'].includes(String(value).toUpperCase());

const rejected=(value:unknown)=>['REJECTED','REJECT'].includes(String(value).toUpperCase());

async function registration(c:PoolClient,id:number){
  const r=await registrationRecord(c,id);
  if(!r)throw invalid('Registration not found.',404);
  if (['SUBMITTED','APPROVED','HANDED_OFF','REJECTED'].includes(r.Status)) {
    const admission = await studentAdmission(c,r.StudentID,r.OJTSemesterID);
    // A valid calculated result remains usable after applications close or for
    // direct QHDN coordination. Those cases have no open round/handoff record.
    if (admission && ['SAVED_ELIGIBILITY','CALCULATED_ELIGIBILITY'].includes(admission.source)) {
      if (r.ProgramID!==r.CurrentProgramID) throw invalid('Chương trình của sinh viên đã thay đổi.',409,'REGISTRATION_PROGRAM_CHANGED');
      if (admission.isStale || admission.status!=='ELIGIBLE')
        throw invalid('Sinh viên cần có kết quả đủ điều kiện OJT còn hiệu lực.',409,
          admission.isStale?'ELIGIBILITY_RESULT_STALE':'CONFIRMED_ELIGIBILITY_REQUIRED');
      return r;
    }
  }
  const handoff=(await findRegistrationHandoff(c, [r.StudentID,r.OJTSemesterID,r.RegistrationID])).rows[0];
  if(!['SUBMITTED','APPROVED','HANDED_OFF','REJECTED'].includes(r.Status)||!handoff)throw invalid('Hồ sơ chưa có kết quả đủ điều kiện hoặc bàn giao hợp lệ. Vui lòng liên hệ QHDN kiểm tra.',409,'REGISTRATION_NOT_HANDED_OFF');
  if(handoff.CalculatedBatchID!==null){
    if(r.ProgramID!==r.CurrentProgramID)throw invalid(`Registration ${r.RegistrationID}: curriculum changed; reject and resubmit the application.`,409,'REGISTRATION_PROGRAM_CHANGED');
    const eligibility=(await findCurrentEligibility(c, [r.StudentID])).rows[0]?.result;
    if(!eligibility||eligibility.batchId!==handoff.CalculatedBatchID)throw invalid('The saved eligibility result no longer matches the academic handoff.',409,'ELIGIBILITY_HANDOFF_STALE');
    if(eligibility.status!=='ELIGIBLE'||eligibility.isStale)throw invalid('A current saved ELIGIBLE result is required for the academic handoff.',409,eligibility.isStale?'ELIGIBILITY_RESULT_STALE':'CONFIRMED_ELIGIBILITY_REQUIRED');
  }else{
    await eligibleOfficial(c,r);
  }
  return r;
}

async function latest(c:PoolClient,r:Row,coordinationId:number){
  const row=(await findLatestCoordinationId(c, [r.RegistrationID])).rows[0];
  if(row?.CoordinationID!==coordinationId)throw invalid('Only the latest coordination can change.',409,'COORDINATION_SUPERSEDED');
}

async function availablePosition(c:PoolClient,id:number,semesterId:number,phasedResult=false,reserved=false){
  if(!phasedResult)await assertPublishedPosition(c,id);
  const p=await record(c,'positions',id),company=await record(c,'companies',p.EnterpriseID);
  if(p.OJTSemesterID!==semesterId)throw invalid('Position belongs to a different semester.',409,'POSITION_SEMESTER_MISMATCH');
  if(company.Status!=='ACTIVE'||(p.Status!=='OPEN'&&!(phasedResult&&p.Status==='CLOSED')))throw invalid('An active company and open position are required.',409,'POSITION_NOT_OPEN');
  if(p.Capacity==null||(await occupied(c,id))-(reserved?1:0)>=p.Capacity)throw invalid('No remaining position capacity.',409,'POSITION_FULL');
  return p;
}

async function noAssignment(c:PoolClient,r:Row){
  if((await hasActiveAssignment(c, [r.StudentID,r.OJTSemesterID])).rowCount)throw invalid('Student already has an assignment in this semester.',409,'ASSIGNMENT_EXISTS');
}

async function mutableAssignment(c:PoolClient,id:number){
  if((await hasOfficialResult(c, [id])).rowCount)throw invalid('Transferred results lock the assignment and evaluation.',409,'OJT_RESULT_CONFIRMED');
}

// The existing transaction helper serializes all academic/OJT writes, including idempotency checks.
async function replay(c:PoolClient,key:string,hash:string,actor:Actor){
  const prior=(await findCoordinationReplay(c, [key])).rows[0];
  if(!prior)return null;
  if(prior.UserID!==actor.userId||prior.detail.after.requestHash!==hash)throw invalid('Idempotency key belongs to another request.',409,'IDEMPOTENCY_CONFLICT');
  const {idempotencyKey,requestHash,actorRole,enteredOnBehalf,...out}=prior.detail.after;
  return {...out,replayed:true};
}

export async function coordinate(body:unknown,actor:Actor,previousId?:number){
  staff(actor);const b=inputObject(body,previousId?['positionId','reason','idempotencyKey']:['registrationId','positionId','applicationId','reason','idempotencyKey']);
  const positionId=positiveId(b.positionId,'positionId'),reason=requiredText(b.reason,'reason',2000),key=requiredText(b.idempotencyKey,'idempotencyKey',100);
  const registrationId=previousId?null:positiveId(b.registrationId,'registrationId');
  const applicationId=b.applicationId===undefined?null:positiveId(b.applicationId,'applicationId');
  const hash=fingerprint({previousId:previousId??null,registrationId,positionId,...(applicationId===null?{}:{applicationId}),reason});
  return academicTransaction(async c=>{
    const prior=await replay(c,key,hash,actor);if(prior)return prior;
    const previous=previousId?await record(c,'coordinations',previousId):null;
    const r=await registration(c,previous?.RegistrationID??registrationId!);
    await noAssignment(c,r);
    const context = await findPlacementContext(c,r.OJTSemesterID);
    if (context.hasOpenRecruitmentRound) {
      const latest = (await lockLatestStudentCoordination(c,[r.RegistrationID])).rows[0];
      const application = !latest?.Decision ? await findLatestPlacementApplication(c,r.StudentID,r.OJTSemesterID,latest?.ApplicationID) : undefined;
      const blockedReason = openRoundCoordinationBlockedReason({ decision:latest?.Decision, rejectionFromDeadline:latest?.rejectionFromDeadline,
        ...application, hasPendingJobApplication:await hasPendingJobApplication(c,r.StudentID,r.OJTSemesterID) }, context);
      if (blockedReason) throw invalid(blockedReason,409,'COORDINATION_NOT_READY');
    }
    if(previous){await latest(c,r,previousId!);if(!rejected(previous.Decision))throw invalid('Only rejected coordinations can be reassigned.',409,'COORDINATION_NOT_REJECTED');if(previous.PositionID===positionId)throw invalid('Choose a different position for reassignment.');}
    else if((await hasCoordination(c, [r.RegistrationID])).rowCount)throw invalid('Coordination already exists. Use reassign after rejection.',409,'COORDINATION_EXISTS');
    const p=await availablePosition(c,positionId,r.OJTSemesterID);
    const application=(await findMatchingJobApplication(c, [r.RegistrationID,positionId,applicationId])).rows[0];
    if(applicationId&&!application)throw invalid('Ứng tuyển không khớp hồ sơ/vị trí hoặc đã kết thúc.',409,'APPLICATION_POSITION_MISMATCH');
    if(!previous&&!application&&(await hasJobApplication(c, [r.RegistrationID])).rowCount)throw invalid('Chọn vị trí sinh viên đã ứng tuyển.',409,'APPLICATION_POSITION_MISMATCH');
    const after=await persist(c,'coordinations',{ApplicationID:application?.ApplicationID??null,RegistrationID:r.RegistrationID,OJTSemesterID:r.OJTSemesterID,EnterpriseID:p.EnterpriseID,PositionID:positionId,CoordinatedBy:actor.userId,Decision:'PENDING',PreviousCoordinationID:previousId??null});
    await log(c,'coordinations',null,after,actor,previous?'REASSIGN':'COORDINATE',reason,{idempotencyKey:key,requestHash:hash});
    await notifyCoordination(c,[after.CoordinationID],'COORDINATED');
    return {...api('coordinations',after),replayed:false};
  });
}

type DecisionOptions = { client?: PoolClient; companyApproval?: boolean; notificationIds?: number[] };

export async function decision(id:number,body:unknown,actor:Actor,options: DecisionOptions = {}){
  const { client, companyApproval = false, notificationIds } = options;
  if(actor.roleCode!=='ENTERPRISE')throw invalid('Chỉ doanh nghiệp được xác nhận đồng ý hoặc từ chối sinh viên.',403,'FORBIDDEN');
  const b=inputObject(body,['decision','reason']);
  const value=enumValue(b.decision,['ACCEPTED','REJECTED'],'decision') as 'ACCEPTED' | 'REJECTED';
  const reason=requiredText(b.reason,'reason',value==='REJECTED'?300:2000);
  return academicTransaction(async c=>{
    // These checks share the calendar write lock. Read them together instead of
    // paying a database round trip for each check on a remote PostgreSQL server.
    const before=(await lockCoordinationDecision(c, [id])).rows[0];
    if(!before)throw invalid('coordinations record not found.',404,'QHDN_RECORD_NOT_FOUND');
    await assertScope(c,actor,before.EnterpriseID);
    if(before.ApplicationPostID)await assertPostPhase(c,before.ApplicationPostID,'RESULTS');
    const r=await registration(c,before.RegistrationID);
    if(!before.IsLatest)throw invalid('Only the latest coordination can change.',409,'COORDINATION_SUPERSEDED');
    if(before.Decision===value&&before.RejectReason===(value==='REJECTED'?reason:null)){

      return {...api('coordinations',before),replayed:true};
    }
    if(accepted(before.Decision)||rejected(before.Decision))throw invalid('The enterprise decision is already final.',409,'DECISION_FINAL');
    if(value==='REJECTED'&&before.Decision!=='PENDING')throw invalid('Chỉ từ chối hồ sơ đang chờ duyệt.',409,'CANDIDATE_NOT_PENDING');
    if(before.HasAssignment)throw invalid('Coordination already has an assignment.',409);
    let officialOjtSemesterId: number | undefined;
    if(value==='ACCEPTED'){
      const periodId = await officialInternshipPeriod(c, r.StudentID, r.OJTSemesterID, id);
      if (!periodId) throw invalid('Chưa xác định được kỳ OJT chính thức của sinh viên.',409,'OJT_OFFICIAL_SEMESTER_REQUIRED');
      officialOjtSemesterId = await ensureOjtSemesterForPeriod(c,periodId);
      const position=(await lockDecisionPosition(c, [before.PositionID,before.EnterpriseID,r.StudentID,r.OJTSemesterID,id,officialOjtSemesterId])).rows[0];
      if(!position)throw invalid('positions record not found.',404,'QHDN_RECORD_NOT_FOUND');
      if(position.CompanyStatus!=='ACTIVE'||position.DeletedAt||position.ArchivedAt)throw invalid('Doanh nghiệp hoặc vị trí không còn hoạt động.',409);
      if(position.HasStudentAssignment)throw invalid('Student already has an assignment in this semester.',409,'ASSIGNMENT_EXISTS');
      if(position.HasAcceptedCoordination)
        throw invalid('Sinh viên đã xác nhận nơi thực tập trong kỳ.',409,'STUDENT_ALREADY_CONFIRMED');
      if(!companyApproval&&!['QHDN_COORDINATION','QHDN_APPLICATION'].includes(before.Source)&&await occupied(c,before.PositionID)>=position.Capacity)throw invalid('Vị trí đã hết chỉ tiêu dùng chung trong kỳ.',409,'POSITION_FULL');
      if(position.EnterpriseID!==before.EnterpriseID)throw invalid('Coordination and position company do not match.',409,'POSITION_COMPANY_MISMATCH');
    }
    const after=(await saveCoordinationDecision(c, [id,value,value==='REJECTED'?reason:null])).rows[0];
    if(officialOjtSemesterId !== undefined){
      await createInternshipAssignment(c, [id,r.StudentID,before.EnterpriseID,before.PositionID,officialOjtSemesterId]);
    }
    if(before.ApplicationID)await saveJobApplicationDecision(c, [before.ApplicationID,value,actor.userId,reason]);
    await refreshSlots(c,before.PositionID);
    await log(c,'coordinations',before,after,actor,'ENTERPRISE_DECISION',reason);
    if (notificationIds) notificationIds.push(id);
    else await notifyCoordination(c,[id],value);
    return {...api('coordinations',after),replayed:false};
  },client);
}

export async function assignmentStatus(id:number,body:unknown,actor:Actor,client:PoolClient) {staff(actor);const b=inputObject(body,['status','reason']),value=enumValue(b.status,['ACTIVE','COMPLETED','CANCELLED'],'status'),reason=requiredText(b.reason,'reason',2000);
  const c=client;
    const before=await record(c,'assignments',id);await mutableAssignment(c,id);
    const current=String(before.Status??'ASSIGNED').toUpperCase();
    if(current===value)return {...api('assignments',before),replayed:true};
    const transitions:Row={ASSIGNED:['ACTIVE','CANCELLED'],ACTIVE:['COMPLETED','CANCELLED'],IN_PROGRESS:['COMPLETED','CANCELLED']};
    if(!transitions[current]?.includes(value))throw invalid('Invalid assignment status transition.',409,'ASSIGNMENT_STATUS_CONFLICT');
    if(value==='COMPLETED'&&!(await hasSubmittedEvaluation(c, [id])).rowCount)throw invalid('Submit an evaluation before completing the assignment.',409,'EVALUATION_REQUIRED');
    if(value==='CANCELLED'&&(await hasAssignmentResult(c, [id])).rowCount)throw invalid('Cannot cancel an assignment with an official result.',409,'ASSIGNMENT_HAS_RESULT');
    await record(c,'positions',before.PositionID);
    const after=await persist(c,'assignments',{Status:value},id);await refreshSlots(c,before.PositionID);await log(c,'assignments',before,after,actor,'ASSIGNMENT_STATUS',reason);return api('assignments',after);

}
