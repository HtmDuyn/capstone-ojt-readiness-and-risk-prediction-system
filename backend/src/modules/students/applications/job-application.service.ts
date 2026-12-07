import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,inputObject,optionalText,positiveId } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { recordOjt202InProgress } from '../../academic/ojt-enrollment/ojt-course-enrollment.service';
import { officialEligibilityWithClient } from '../../eligibility/checks/eligibility.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import { event,registrationApi,registrationRecord } from '../../ojt-registration/registrations/registration.service';
import type { Row } from "../../ojt-registration/windows/window.types";
import { occupied } from '../../recruitment/capacity/position-capacity.service';
import { requireLifecycleSchema } from '../../recruitment/schedules/lifecycle.service';
import { assertPostPhase, expireRecruitmentResponses } from '../../recruitment/windows/round-policy';
import { audit } from '../../system/audit.repository';
import { currentCV } from '../cv/cv.service';
import { validateCertificateLinks } from './certificate.service';
import * as applicationRepo from './job-application.repository';
import { matchingOpportunityReads } from './matching-opportunity-reads';
import { applicationAcademicEligibility,applicationProgressBlockers,applicationRoundBlockers,throwApplicationBlocker } from './ojt-application-policy';
import { hasPendingJobApplication } from './ojt-application.repository';

export async function ownStudent(c:PoolClient,actor:Actor) {
  if(actor.roleCode!=='STUDENT')throw invalid('Chức năng dành cho sinh viên.',403,'FORBIDDEN');
  const s=await applicationRepo.activeStudentForActor(c,actor.studentId,actor.userId);
  if(!s)throw invalid('Không có hồ sơ sinh viên đang hoạt động.',403,'STUDENT_INACTIVE');return s;
}

export async function applyToPosition(body:unknown,actor:Actor) {
  const b=inputObject(body,['registrationId','windowId','postId','positionId','coverLetter','application','certificates']);
  const certificates=validateCertificateLinks(b.certificates);
  const requestedRegistrationId=b.registrationId===undefined?null:positiveId(b.registrationId,'registrationId');
  const windowId=b.windowId===undefined?null:positiveId(b.windowId,'windowId');
  if(requestedRegistrationId===null&&windowId===null)throw invalid('windowId is required for a direct OJT application.',400,'OJT_REGISTRATION_WINDOW_REQUIRED');
  const postId=positiveId(b.postId,'postId'),positionId=positiveId(b.positionId,'positionId'),letter=optionalText(b.coverLetter,'coverLetter',5000);
  const form=b.application===undefined?{}:inputObject(b.application,['contactPhone','contactEmail','note']);
  return academicTransaction(async c=>{
    const s=await ownStudent(c,actor);
    await applicationRepo.lockStudent(c,s.StudentID);
    await requireLifecycleSchema(c);
    await assertPostPhase(c,postId,'APPLICATION');
    const applicationForm={
      contactPhone:optionalText(form.contactPhone??s.Phone,'contactPhone',30),
      contactEmail:optionalText(form.contactEmail??s.Email,'contactEmail',100),
      note:optionalText(form.note,'note',2000),
    };
    if(applicationForm.contactEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicationForm.contactEmail))throw invalid('contactEmail is invalid.');
    const requestedRegistration=requestedRegistrationId
      ? await registrationRecord(c,requestedRegistrationId)
      : null;
    if(requestedRegistration&&requestedRegistration.StudentID!==s.StudentID)throw invalid('Chỉ được ứng tuyển bằng hồ sơ của mình.',403,'FORBIDDEN');
    const selectedWindowId=windowId??requestedRegistration?.WindowID;
    if(!selectedWindowId)throw invalid('Chọn đợt đăng ký OJT trước khi nộp hồ sơ.',400,'OJT_REGISTRATION_WINDOW_REQUIRED');
    const w=await applicationRepo.lockedRegistrationWindow(c,selectedWindowId);
    if(!w)throw invalid('Registration window not found.',404,'REGISTRATION_WINDOW_NOT_FOUND');
    let r:Row|null=null;

    const semesterId=w?.OJTSemesterID??requestedRegistration?.OJTSemesterID;
    if(!semesterId)throw invalid('OJT semester is required.',400,'OJT_SEMESTER_REQUIRED');
    if(w){
      const now=await applicationRepo.databaseNow(c);
      if(w.Status!=='OPEN'||now<new Date(w.StartsAt)||now>=new Date(w.EndsAt))throw invalid('Đợt đăng ký sinh viên đã đóng hoặc ngoài thời hạn.',409,'OJT_REGISTRATION_WINDOW_UNAVAILABLE');
      const studentScope=await applicationRepo.studentScope(c,s.StudentID);
      for(const [key,value] of [['programIds',studentScope.ProgramID],['majorIds',studentScope.SpecializationID],['cohortIds',studentScope.CohortID],['groupCodes',studentScope.GroupCode],['studentIds',s.StudentID]] as const){
        if(w.Scope?.[key]&&!w.Scope[key].includes(value))throw invalid('Student is outside the registration window scope.',403,'REGISTRATION_OUT_OF_SCOPE');
      }
    }

    const p=await applicationRepo.lockedPostPosition(c,positionId,postId);
    if(!p)throw invalid('Vị trí không thuộc tin tuyển dụng.',404,'POSITION_NOT_FOUND');
    if(w?.RecruitmentRoundID&&w.RecruitmentRoundID!==p.PostWindowID)throw invalid('Vị trí không thuộc đợt ứng tuyển đã chọn.',409,'RECRUITMENT_ROUND_MISMATCH');
    if(p.OJTSemesterID!==semesterId||p.EnterpriseID!==p.PostEnterpriseID)throw invalid('Vị trí không khớp kỳ OJT/doanh nghiệp.',409,'POSITION_SEMESTER_MISMATCH');
    const now=await applicationRepo.databaseNow(c);
    if(p.PostStatus!=='PUBLISHED'||(p.DeadlineAt&&now>=new Date(p.DeadlineAt)))throw invalid('Tin chưa công bố hoặc đã hết hạn.',409,'RECRUITMENT_NOT_PUBLISHED');
    if(p.Status!=='OPEN'||p.CompanyStatus!=='ACTIVE')throw invalid('Vị trí/doanh nghiệp không nhận ứng tuyển.',409,'POSITION_NOT_OPEN');
    if(p.Capacity==null||await occupied(c,positionId)>=p.Capacity)throw invalid('Vị trí đã hết chỉ tiêu.',409,'POSITION_FULL');

    const existingRegistrationId=requestedRegistration?.RegistrationID??await applicationRepo.lockedRegistrationId(c,s.StudentID,semesterId);
    r=existingRegistrationId?await registrationRecord(c,existingRegistrationId):null;
    if(r&&r.OJTSemesterID!==semesterId)throw invalid('Registration and selected OJT semester do not match.',409,'REGISTRATION_SEMESTER_MISMATCH');
    if(r&&!['SUBMITTED','APPROVED','HANDED_OFF','REJECTED'].includes(r.Status))throw invalid('Hồ sơ đăng ký OJT không hợp lệ.',409,'REGISTRATION_NOT_ACTIVE');
    const latestCoordination=r?await applicationRepo.latestCoordination(c,r.RegistrationID):null;
    const academic=await applicationAcademicEligibility(c,s.StudentID,semesterId,true);
    if(academic.blockers.length)throwApplicationBlocker(academic.blockers[0]);
    const progress=await applicationProgressBlockers(c,s.StudentID,semesterId);
    if(progress.length){
      const currentApplication=progress[0]==='APPLICATION_ALREADY_IN_PROCESS'&&latestCoordination?.Decision!=='REJECTED'&&latestCoordination?.PositionID===positionId&&latestCoordination?.ApplicationID
        ? await applicationRepo.applicationById(c,latestCoordination.ApplicationID)
        : null;
      const currentForm=r?.Application??{};
      if(currentApplication?.postId===postId&&currentApplication?.coverLetter===letter&&(!w||r?.WindowID===w.WindowID)
        &&JSON.stringify(currentApplication.certificates??[])===JSON.stringify(certificates)
        &&currentForm.contactPhone===applicationForm.contactPhone
        &&currentForm.contactEmail===applicationForm.contactEmail
        &&currentForm.note===applicationForm.note)return {...currentApplication,replayed:true};
      throwApplicationBlocker(progress[0]);
    }
    const previousPositionApplication=r?await applicationRepo.previousPositionApplication(c,r.RegistrationID,postId,positionId):null;
    if(previousPositionApplication)throwApplicationBlocker('APPLICATION_POSITION_ALREADY_SUBMITTED');
    const admission = academic.admission!;
    const cv=await currentCV(c,s.StudentID);
    if(!cv)throw invalid('Upload a PDF CV before applying.',409,'CV_REQUIRED');
    const pathway={...academic.pathway,admissionSource:admission.source};
    await recordOjt202InProgress(c,s.StudentID,semesterId,actor.userId);
    if(!r){
      const row=await applicationRepo.createOjtRegistration(c,[s.StudentID,semesterId,w?.WindowID??null,s.ProgramID,JSON.stringify(applicationForm),actor.userId,JSON.stringify({academicPeriodId:w?.AcademicPeriodID??null,requiredRelativeSemester:w?.RequiredRelativeSemester??6,...pathway})]);
      r=await registrationRecord(c,row.RegistrationID);
      await event(c,r,actor.userId,'SUBMITTED');
      await audit(c,actor.userId,'OJTRegistrations',r.RegistrationID,'SUBMIT',null,registrationApi(r));
    }else{
      if(r.ProgramID!==s.ProgramID)throw invalid('Curriculum changed; refresh the OJT registration before applying.',409,'REGISTRATION_PROGRAM_CHANGED');
      if(w){
        const beforeRegistration=registrationApi(r);
        await applicationRepo.resubmitOjtRegistration(c,[r.RegistrationID,w.WindowID,JSON.stringify(applicationForm),actor.userId]);
        r=await registrationRecord(c,r.RegistrationID);
        await event(c,r,actor.userId,'SUBMITTED');
        await audit(c,actor.userId,'OJTRegistrations',r.RegistrationID,'DIRECT_APPLICATION',beforeRegistration,registrationApi(r));
      }
    }
    if(await applicationRepo.hasActiveAssignment(c,r.RegistrationID))throw invalid('Đã có phân công thực tập.',409,'ASSIGNMENT_EXISTS');
    // Clear any expired response that still occupies the registration's unique application slot.
    if (existingRegistrationId && await hasPendingJobApplication(c,s.StudentID,semesterId,'expired')) {
      await expireRecruitmentResponses(c);
    }
    const eligibility=admission;
    let applicationId:number;
    {
      applicationId=await applicationRepo.createJobApplication(c,[r.RegistrationID,s.StudentID,semesterId,postId,positionId,p.EnterpriseID,cv?.id??null,eligibility.checkId??null,letter]);
    }
    await applicationRepo.setCertificates(c,applicationId,certificates);
    await applicationRepo.setSnapshot(c,applicationId,{application:applicationForm,position:p,post:{id:postId,windowId:p.PostWindowID},coverLetter:letter,certificates,cvFileId:cv.id});
    const coordination=await applicationRepo.createCoordination(c,[r.RegistrationID,p.EnterpriseID,positionId,actor.userId,applicationId,semesterId,latestCoordination?.CoordinationID??null]);
    const out=await applicationRepo.applicationById(c,applicationId);
    await audit(c,actor.userId,'JobApplications',applicationId,'APPLY',null,out);
    await audit(c,actor.userId,'StudentEnterpriseCoordination',coordination.CoordinationID,'DIRECT_APPLICATION',null,{
      id:coordination.CoordinationID,registrationId:r.RegistrationID,applicationId,enterpriseId:p.EnterpriseID,positionId,decision:'PENDING',
    });
    return {...out,replayed:false};
  });
}

export async function listApplications(params:Row,actor:Actor,existingClient?:PoolClient) {
  const p=pagination(params,['applicationId','studentId','registrationId','ojtSemesterId','companyId','positionId','status']);
  if(p.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
  return readTransaction(async c=>{
    if(!['ADMIN','OJT_COORD','STUDENT'].includes(actor.roleCode))throw invalid('Không có quyền xem ứng tuyển.',403,'FORBIDDEN');
    const filters:Record<string,unknown>={};
    const ownStudentId=actor.roleCode==='STUDENT'?(await ownStudent(c,actor)).StudentID:null;
    for(const key of ['applicationId','studentId','registrationId','ojtSemesterId','companyId','positionId'])if(params[key]!==undefined)filters[key]=positiveId(params[key],key);
    if(params.status!==undefined)filters.status=enumValue(params.status,['SUBMITTED','REVIEWING','INTERVIEW','OFFERED','ACCEPTED','REJECTED','WITHDRAWN'],'status');
    const {items,total}=await applicationRepo.applicationPage(c,filters,ownStudentId,p.limit,p.offset);
    return {items:await enrichListRows(c,items),total,page:p.page,limit:p.limit};
  },existingClient);
}

export async function studentOpportunities(params:Row,actor:Actor,existingClient?:PoolClient,matchingOnly=false) {
  const p=pagination(params,['windowId']),windowId=params.windowId===undefined?null:positiveId(params.windowId,'windowId');
  if(p.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
  return readTransaction(async c=>{
    const s=await ownStudent(c,actor);
    if(windowId===null){
      const {rows,total}=await applicationRepo.generalOpportunities(c,s.StudentID,p.limit,p.offset);
      const blockers=['REGISTRATION_WINDOW_REQUIRED'];
      const items=rows.map(pos=>({...pos,remainingSlots:Number(pos.remainingSlots),canApply:false,blockers:[...blockers,...(pos.applicationId!=null?['APPLICATION_POSITION_ALREADY_SUBMITTED']:[]),...(Number(pos.remainingSlots)<=0?['POSITION_FULL']:[])]}));
      return {items:await enrichListRows(c,items),total,page:p.page,limit:p.limit,registrationId:null,windowId:null,ojtSemesterId:null,
        officialEligibility:null,admissionEligibility:null,canApply:false,blockers};
    }
    const w=await applicationRepo.opportunityWindow(c,windowId);
    if(!w)throw invalid('Registration window not found.',404,'REGISTRATION_WINDOW_NOT_FOUND');
    if(matchingOnly)c=await matchingOpportunityReads(c,s.StudentID,w);
    const semesterId=w.OJTSemesterID;
    // Matching needs the live application blockers below, not the separate
    // academic-report payload or expanded catalog relations.
    const official=matchingOnly?null:await officialEligibilityWithClient(c,s.StudentID,semesterId,{lockSource:false});
    const academic=await applicationAcademicEligibility(c,s.StudentID,semesterId);
    const admission=academic.admission;
    const r=await applicationRepo.studentRegistration(c,s.StudentID,semesterId);
    const studentScope=await applicationRepo.opportunityStudentScope(c,s.StudentID);
    const blockers:string[]=[...academic.blockers];
    if(r&&r.ProgramID!==s.ProgramID)blockers.push('REGISTRATION_PROGRAM_CHANGED');
    if(w.HistoricalRound||w.Status!=='OPEN'||w.Now<new Date(w.StartsAt)||w.Now>=new Date(w.EndsAt))blockers.push('OJT_REGISTRATION_WINDOW_UNAVAILABLE');
    for(const [key,value] of [['programIds',s.ProgramID],['majorIds',studentScope.SpecializationID],['cohortIds',studentScope.CohortID],['groupCodes',studentScope.GroupCode],['studentIds',s.StudentID]] as const){
      if(w.Scope?.[key]&&!w.Scope[key].includes(value))blockers.push('REGISTRATION_OUT_OF_SCOPE');
    }
    blockers.push(...await applicationProgressBlockers(c,s.StudentID,semesterId));
    blockers.push(...await applicationRoundBlockers(c,w.RecruitmentRoundID));
    const readOpportunities=matchingOnly?applicationRepo.scopedMatchingOpportunities:applicationRepo.scopedOpportunities;
    const {rows,total}=await readOpportunities(c,semesterId,s.StudentID,w.RecruitmentRoundID??null,w.HistoricalRound && !blockers.includes('REGISTRATION_OUT_OF_SCOPE'),p.limit,p.offset);
    const items=rows.map(pos=>{const reasons=[...blockers,...(pos.applicationId!=null?['APPLICATION_POSITION_ALREADY_SUBMITTED']:[]),...(Number(pos.remainingSlots)<=0?['POSITION_FULL']:[])];return {...pos,remainingSlots:Number(pos.remainingSlots),canApply:!reasons.length,blockers:reasons};});
    return {items:matchingOnly?items:await enrichListRows(c,items),total,page:p.page,limit:p.limit,registrationId:r?.RegistrationID??null,windowId,ojtSemesterId:semesterId,officialEligibility:official,admissionEligibility:admission,canApply:!blockers.length&&items.some(item=>item.canApply),blockers};
  },existingClient);
}
