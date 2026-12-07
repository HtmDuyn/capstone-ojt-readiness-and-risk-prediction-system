import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { enumValue,inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { assertOjtPathway } from '../../academic/calendar/pathway.service';
import { recordOjt202InProgress } from '../../academic/ojt-enrollment/ojt-course-enrollment.service';
import { record } from '../../ojt-catalog/catalog-record.service';
import { staff } from '../../ojt-catalog/staff.policy';
import type { Row } from "../../ojt-registration/windows/window.types";
import { expireRecruitmentResponses } from '../../recruitment/windows/round-policy';
import { requireStudentAdmission } from '../../student-portal/admission.service';
import { hasPendingJobApplication } from '../../students/applications/ojt-application.repository';
import { audit } from '../../system/audit.repository';
import { coordinationCompanies } from './placement-slots';
import { bulkCoordinationBlockedReason,coordinationAvailability,isPendingCoordination } from './placement.policy';
import { findAvailableCompanyPosition,findLatestPlacementApplication,findPlacementBoard,findPlacementContext,findPlacementDashboardSummary,findPlacementSemester,hasExistingStudentPlacement,insertPlacementCoordination,insertPlacementRegistration,lockLatestStudentCoordination,lockPlacementStudent,lockStudentRegistration,placementSchemaReady,supersedeCoordination,withdrawPlacementApplication } from './placement.repository';

export async function requirePlacementSchema(c:PoolClient){
 const ready=await placementSchemaReady(c);
 if(!ready)throw invalid('Database chưa đồng bộ schema OJT placement. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'PLACEMENT_MIGRATION_REQUIRED');
}

export async function placementContext(c:PoolClient,semesterId:number){
 return findPlacementContext(c,semesterId);
}

export async function placementBoard(params:Row,actor:Actor){
 staff(actor);const semesterId=positiveId(params.ojtSemesterId,'ojtSemesterId');
 return readTransaction(async c=>{
  await requirePlacementSchema(c);
  const context=await placementContext(c,semesterId);
  const {items,positions,confirmedCounts}=await findPlacementBoard(c,semesterId);
  const students=items.map(student=>({...student,...coordinationAvailability(student,context)}));
  return {canCoordinate:students.some(student=>student.canCoordinate),summaryReady:context.roundCount>0&&context.unfinished===0,context,companies:coordinationCompanies(positions,confirmedCounts),positions,items:students};
 });
}

/** Dashboard projection: aggregate roster and company totals without loading the full placement board. */
export async function placementDashboardSummary(params:Row,actor:Actor){
 staff(actor);const semesterId=positiveId(params.ojtSemesterId,'ojtSemesterId');
 return readTransaction(async c=>{
  await requirePlacementSchema(c);
  const {roster,companies}=await findPlacementDashboardSummary(c,semesterId);
  const counts=roster.rows[0]??{handedOff:0,assigned:0,waiting:0,rejected:0};
  const handedOff=Number(counts.handedOff),assigned=Number(counts.assigned),waiting=Number(counts.waiting),rejected=Number(counts.rejected);
  return {stats:{handedOff,assigned,waiting,rejected,acceptanceRate:handedOff?Math.round(assigned/handedOff*1000)/10:0},companies:companies.rows};
 });
}

export async function supplementPlacement(body:unknown,actor:Actor){
 staff(actor);const b=inputObject(body,['studentId','ojtSemesterId','positionId','companyId','source','reason']);
 const studentId=positiveId(b.studentId,'studentId'),semesterId=positiveId(b.ojtSemesterId,'ojtSemesterId');
 if((b.companyId===undefined)===(b.positionId===undefined))throw invalid('Chọn một doanh nghiệp hoặc một vị trí tiếp nhận.');
 const companyId=b.companyId===undefined?null:positiveId(b.companyId,'companyId');
 let positionId=b.positionId===undefined?null:positiveId(b.positionId,'positionId');
 const source=enumValue(b.source,['QHDN_APPLICATION','QHDN_COORDINATION'],'source'),reason=requiredText(b.reason,'reason',2000);
 return academicTransaction(async c=>{
  await requirePlacementSchema(c);
  const term=(await findPlacementSemester(c, [semesterId])).rows[0];
  if(!term)throw invalid('Không tìm thấy kỳ OJT.',404);
  if(['CLOSED','ARCHIVED'].includes(term.Status))throw invalid('Kỳ OJT đã đóng; chỉ có thể xem hồ sơ.',409,'OJT_SEMESTER_CLOSED');
  const s=(await lockPlacementStudent(c, [studentId])).rows[0];
  if(!s)throw invalid('Sinh viên không còn hoạt động.',409);
  const admission=await requireStudentAdmission(c,studentId,semesterId);
  const activeCoordination = source === 'QHDN_COORDINATION' && ['ACTIVE','OPEN'].includes(term.Status);
  if (!activeCoordination) await assertOjtPathway(c,studentId,semesterId);
  if((await hasExistingStudentPlacement(c, [studentId,semesterId])).rowCount)throw invalid('Sinh viên đã có nơi thực tập trong kỳ này.',409,'ASSIGNMENT_EXISTS');
  let r=(await lockStudentRegistration(c, [studentId,semesterId])).rows[0];
  let previous = r && (await lockLatestStudentCoordination(c, [r.RegistrationID])).rows[0];
  let pending = isPendingCoordination(previous?.Decision);
  if(pending && previous.Source?.startsWith('QHDN_')){
   if((companyId!==null?previous.EnterpriseID===companyId:previous.PositionID===positionId)&&previous.Source===source&&previous.CoordinationReason===reason)return {...previous,replayed:true};
   if(companyId===null)throw invalid('Sinh viên đang chờ doanh nghiệp phản hồi điều phối trước.',409,'COORDINATION_PENDING');
  }
  const context = await placementContext(c,semesterId);
  const application = context.hasOpenRecruitmentRound && !previous?.Decision
    ? await findLatestPlacementApplication(c,studentId,semesterId,previous?.ApplicationID) : undefined;
  const state = { decision: previous?.Decision, source: previous?.Source, rejectionFromDeadline: previous?.rejectionFromDeadline,
    ...application,
    hasPendingJobApplication: (companyId !== null || context.hasOpenRecruitmentRound) && await hasPendingJobApplication(c,studentId,semesterId) };
  const blockedReason = companyId !== null
    ? bulkCoordinationBlockedReason({ ...state, linkedApplicationId: previous?.ApplicationID, isFreshEligible: true }, context)
    : coordinationAvailability({ ...state,
      isFreshEligible:source==='QHDN_COORDINATION'&&(activeCoordination||admission.source==='SAVED_ELIGIBILITY')&&admission.status==='ELIGIBLE'&&!admission.isStale,
    }, context).coordinationBlockedReason;
  if(blockedReason)throw invalid(blockedReason,409,'COORDINATION_NOT_READY');
  if(companyId!==null){
   const available=(await findAvailableCompanyPosition(c, [companyId,semesterId])).rows[0];
   if(!available)throw invalid('Doanh nghiệp chưa có dữ liệu tiếp nhận khả dụng trong kỳ OJT này.',409,'COORDINATION_COMPANY_UNAVAILABLE');
   positionId=available.id;
  }
  const p=await record(c,'positions',positionId!),company=await record(c,'companies',p.EnterpriseID);
  if(p.OJTSemesterID!==semesterId||p.DeletedAt||p.ArchivedAt||company.Status!=='ACTIVE'||company.DeletedAt||p.Status==='ARCHIVED')throw invalid('Vị trí hoặc doanh nghiệp không phù hợp với kỳ OJT.',409);
  if (companyId !== null && await hasPendingJobApplication(c,studentId,semesterId,'expired')) {
   await expireRecruitmentResponses(c);
   previous = r && (await lockLatestStudentCoordination(c, [r.RegistrationID])).rows[0];
   pending = isPendingCoordination(previous?.Decision);
  }
  if(!r)r=(await insertPlacementRegistration(c, [studentId,semesterId,s.ProgramID,actor.userId,activeCoordination ? {activeQhdnCoordination:true} : null])).rows[0];
  await recordOjt202InProgress(c,studentId,semesterId,actor.userId);
  if(pending){
   await supersedeCoordination(c, [previous.CoordinationID]);
   await audit(c,actor.userId,'StudentEnterpriseCoordination',previous.CoordinationID,'SUPERSEDE_FOR_COORDINATION',previous,{reason},reason);
  }
  if (companyId === null && pending && previous.ApplicationID)
   await withdrawPlacementApplication(c, [previous.ApplicationID,reason,actor.userId]);
  const row=(await insertPlacementCoordination(c, [r.RegistrationID,semesterId,p.EnterpriseID,positionId,actor.userId,previous?.CoordinationID??null,source,reason])).rows[0];
  await audit(c,actor.userId,'StudentEnterpriseCoordination',row.CoordinationID,'QHDN_SUPPLEMENT',null,row,reason);
  return row;
 });
}
