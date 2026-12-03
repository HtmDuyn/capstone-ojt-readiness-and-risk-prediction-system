import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { detailPagination } from '../../../shared/detail-pagination';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,inputObject,optionalText,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { assertOjtPathway } from '../../academic/calendar/pathway.service';
import { recordOjt202InProgress } from '../../academic/ojt-enrollment/ojt-course-enrollment.service';
import { fingerprint,officialEligibilityWithClient } from '../../eligibility/checks/eligibility.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import { requireStudentAdmission } from '../../student-portal/admission.service';
import { audit } from '../../system/audit.repository';
import { windowRecord } from "../windows/window.service";
import type { Row } from "../windows/window.types";
import { coordinatorCanReadRegistration,countRegistrationAssignments,countRegistrationCoordinations,countRegistrationEvents,countRegistrations,databaseNow,findHandoffSnapshot,findOwnStudentId,findRegistration,findRegistrationAssignments,findRegistrationCoordinations,findRegistrationEvents,findRegistrationForUpdate,findRegistrationIdForStudentSemester,findRegistrations,insertRegistrationEvent,lockRegistrationStudent,registrationHasCoordination,savePathwaySnapshot,saveSubmittedRegistration,studentOwnsRegistration,type RegistrationFilters } from './registration.repository';
export { registrationSelect } from './registration.repository';

export const registrationApi=(r:Row)=>({id:r.RegistrationID,studentId:r.StudentID,studentCode:r.StudentCode,fullName:r.FullName,email:r.Email,phone:r.Phone,ojtSemesterId:r.OJTSemesterID,windowId:r.WindowID,window:r.Window??null,programId:r.ProgramID,currentProgramId:r.CurrentProgramID,programCode:r.ProgramCode,programName:r.ProgramName,cohortId:r.CohortID,groupCode:r.GroupCode,status:r.Status==='HANDED_OFF'?'LEGACY_REVIEW_REQUIRED':r.Status,registrationStatus:r.Status==='HANDED_OFF'?'LEGACY_REVIEW_REQUIRED':r.Status,handoffStatus:r.HandoffID?'HANDED_OFF':'NOT_HANDED_OFF',legacyStatus:r.Status==='HANDED_OFF'?r.Status:null,application:((value:Row)=>{const {cvUrl,...rest}=value;return {...rest,cv:r.CV??null};})(r.Application??{}),pathway:r.PathwaySnapshot,registeredAt:r.RegisteredAt,updatedAt:r.UpdatedAt,submittedBy:r.SubmittedBy,review:r.ReviewedAt?{decision:r.Status==='REJECTED'?'REJECT':'APPROVE',checkId:r.ReviewCheckID,reviewedBy:r.ReviewedBy,reviewedAt:r.ReviewedAt,reason:r.ReviewReason}:null,handoff:r.HandoffID?{id:r.HandoffID,checkId:r.HandoffCheckID,handedOffAt:r.HandedOffAt,handedOffBy:r.HandedOffBy}:null});

export async function registrationRecord(c:PoolClient,id:number):Promise<Row> {const row=await findRegistrationForUpdate(c,id);if(!row)throw invalid('OJT registration not found.',404,'OJT_REGISTRATION_NOT_FOUND');return row;}

export async function assertRecordAccess(c:PoolClient,r:Row,actor:Actor) {if(actor.roleCode==='ADMIN')return;if(actor.roleCode==='OJT_COORD'&&await coordinatorCanReadRegistration(c,r.StudentID,r.OJTSemesterID))return;if(actor.roleCode==='STUDENT'&&await studentOwnsRegistration(c,r.StudentID,actor.userId))return;throw invalid('You cannot access this registration.',403,'FORBIDDEN');}

function application(value:unknown) {const keys=['contactPhone','contactEmail','note'];let b:Row={};if(value!==undefined){if(!value||typeof value!=='object'||Array.isArray(value))throw invalid('application must be a JSON object.');b=value as Row;for(const key of Object.keys(b))if(!keys.includes(key))throw invalid(`Unknown application field: ${key}.`);}
 const phone=optionalText(b.contactPhone,'contactPhone',30),email=optionalText(b.contactEmail,'contactEmail',100),note=optionalText(b.note,'note',2000);if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw invalid('contactEmail is invalid.');return {contactPhone:phone,contactEmail:email,note};}

export async function event(c:PoolClient,r:Row,actor:number,action:string,reason?:string,key?:string,hash?:string) {await insertRegistrationEvent(c,r.RegistrationID,registrationApi(r),actor,action,reason,key,hash);}

export async function submit(body:unknown,actor:Actor) {const b=inputObject(body,['windowId','studentId','application']);const windowId=positiveId(b.windowId,'windowId'),form=application(b.application);return academicTransaction(async c=>{
 let studentId:number;if(actor.roleCode==='STUDENT'){const ownId=await findOwnStudentId(c,actor.userId);if(!ownId)throw invalid('Student profile not found.',404);studentId=ownId;if(b.studentId!==undefined&&positiveId(b.studentId,'studentId')!==studentId)throw invalid('You can only submit your own registration.',403,'FORBIDDEN');}else studentId=positiveId(b.studentId,'studentId');
 const s=await lockRegistrationStudent(c,studentId);if(!s)throw invalid('Student not found.',404);
 if(s.Status!=='ACTIVE'||s.AccountStatus!=='ACTIVE'||(s.ProgramStatus!=null&&s.ProgramStatus!=='PUBLISHED'))throw invalid('Registration requires an active student/account and a published curriculum.',409,'REGISTRATION_STUDENT_INACTIVE');
 const w=await windowRecord(c,windowId),now=await databaseNow(c);if(w.Status!=='OPEN'||now<new Date(w.StartsAt)||now>=new Date(w.EndsAt))throw invalid('Registration window is closed or outside its deadline.',409,'OJT_REGISTRATION_WINDOW_UNAVAILABLE');
 const admission = await requireStudentAdmission(c,studentId,w.OJTSemesterID);
 const scope=w.Scope;for(const [key,value] of [['programIds',s.ProgramID],['majorIds',s.SpecializationID],['cohortIds',s.CohortID],['groupCodes',s.GroupCode],['studentIds',studentId]] as const)if(scope[key]&&!scope[key].includes(value))throw invalid('Student is outside the registration window scope.',403,'REGISTRATION_OUT_OF_SCOPE');
 const pathway={...await assertOjtPathway(c,studentId,w.OJTSemesterID,false),admissionSource:admission.source};
 await recordOjt202InProgress(c,studentId,w.OJTSemesterID,actor.userId);
 const existingId=await findRegistrationIdForStudentSemester(c,studentId,w.OJTSemesterID);let before:Row|null=null;if(existingId){before=await registrationRecord(c,existingId);if(!before.WindowID)throw invalid('Legacy applications must be reconciled before using the new submission workflow.',409,'LEGACY_REGISTRATION');if(before.Status==='SUBMITTED'&&before.WindowID===windowId&&before.ProgramID===s.ProgramID&&fingerprint(before.Application)===fingerprint(form))return {...registrationApi(before),replayed:true};if(before.Status!=='REJECTED')throw invalid('A registration already exists for this semester. Only rejected applications can be resubmitted.',409,'OJT_REGISTRATION_EXISTS');if(await registrationHasCoordination(c,before.RegistrationID))throw invalid('This registration is already being processed by QHDN.',409);}
 const registrationId=await saveSubmittedRegistration(c,{existingId:before?.RegistrationID,studentId,semesterId:w.OJTSemesterID,windowId,programId:s.ProgramID,form,actorId:actor.userId});await savePathwaySnapshot(c,registrationId,{academicPeriodId:w.AcademicPeriodID,requiredRelativeSemester:w.RequiredRelativeSemester,...pathway});const after=await registrationRecord(c,registrationId);await event(c,after,actor.userId,before?'RESUBMITTED':'SUBMITTED');await audit(c,actor.userId,'OJTRegistrations',registrationId,before?'RESUBMIT':'SUBMIT',before?registrationApi(before):null,registrationApi(after));return {...registrationApi(after),replayed:false};
 });}

export async function eligibleOfficial(c:PoolClient,r:Row) {if(r.ProgramID===null||r.ProgramID!==r.CurrentProgramID)throw invalid(`Registration ${r.RegistrationID}: curriculum changed; reject and resubmit the application.`,409,'REGISTRATION_PROGRAM_CHANGED');const result=await officialEligibilityWithClient(c,r.StudentID,r.OJTSemesterID);if(!result||result.status!=='ELIGIBLE'||result.isStale)throw invalid(`Registration ${r.RegistrationID}: current confirmed ELIGIBLE result is required.`,409,result?.isStale?'ELIGIBILITY_CHECK_STALE':'CONFIRMED_ELIGIBILITY_REQUIRED');return result;}

export async function listRegistrations(params:Row,actor:Actor) {
 if(!['ADMIN','OJT_COORD','STUDENT'].includes(actor.roleCode))throw invalid('Role not permitted.',403,'FORBIDDEN');
 const p=pagination(params,['registrationId','ojtSemesterId','windowId','status','studentId','programId','cohortId','groupCode','search','historyPage','historyLimit','coordinationPage','coordinationLimit','assignmentPage','assignmentLimit']);
 if(p.offset>2147483647)throw invalid('Pagination exceeds the allowed range.');
 const registrationId=params.registrationId===undefined?undefined:positiveId(params.registrationId,'registrationId');
 const hp=detailPagination(params,'registrationId','history'),cp=detailPagination(params,'registrationId','coordination'),ap=detailPagination(params,'registrationId','assignment');
 const filter:RegistrationFilters={roleCode:actor.roleCode,userId:actor.userId};
 for(const key of ['registrationId','ojtSemesterId','windowId','studentId','programId','cohortId'] as const)if(params[key]!==undefined)filter[key]=positiveId(params[key],key);
 if(params.status!==undefined)filter.status=enumValue(params.status,['SUBMITTED','APPROVED','REJECTED','HANDED_OFF'],'status');
 if(params.groupCode!==undefined)filter.groupCode=enumValue(params.groupCode,['A','B','C','D'],'groupCode');
 if(params.search!==undefined)filter.search=requiredText(params.search,'search',100);
 return readTransaction(async c=>{
  // Preserve the old detail access check, even if other list filters would hide this ID.
  if(registrationId!==undefined){const selected=await findRegistration(c,registrationId);if(selected)await assertRecordAccess(c,selected,actor);}
  const total=await countRegistrations(c,filter);
  const rows=await findRegistrations(c,filter,p.limit,p.offset);
  const items:Row[]=await enrichListRows(c,rows.map(registrationApi));
  if(registrationId!==undefined)for(const item of items){
   item.officialEligibility=await officialEligibilityWithClient(c,item.studentId,item.ojtSemesterId,{lockSource:false});
   item.handoffSnapshot=await findHandoffSnapshot(c,item.studentId,item.ojtSemesterId);
   const historyTotal=await countRegistrationEvents(c,item.id);
   const history=await findRegistrationEvents(c,item.id,hp.limit,hp.offset);
   item.history=await enrichListRows(c,history);item.historyPagination={total:historyTotal,page:hp.page,limit:hp.limit};
   const coordinationTotal=await countRegistrationCoordinations(c,item.id);
   const coordination=await findRegistrationCoordinations(c,item.id,cp.limit,cp.offset);
   item.coordination=await enrichListRows(c,coordination.map(row=>({...row,id:row.CoordinationID,registrationId:row.RegistrationID,applicationId:row.ApplicationID,companyId:row.EnterpriseID,positionId:row.PositionID,ojtSemesterId:row.OJTSemesterID,decision:row.Decision,coordinatedBy:row.CoordinatedBy})));
   item.coordinationPagination={total:coordinationTotal,page:cp.page,limit:cp.limit};
   const assignmentTotal=await countRegistrationAssignments(c,item.id);
   const assignments=await findRegistrationAssignments(c,item.id,ap.limit,ap.offset);
   item.assignments=await enrichListRows(c,assignments.map(row=>({...row,id:row.AssignmentID,coordinationId:row.CoordinationID,studentId:row.StudentID,companyId:row.EnterpriseID,positionId:row.PositionID,status:row.Status,startDate:row.StartDate,endDate:row.EndDate})));
   item.assignmentsPagination={total:assignmentTotal,page:ap.page,limit:ap.limit};
  }
  return {items,total,page:p.page,limit:p.limit};
 });
}
