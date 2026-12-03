import type { PoolClient } from 'pg';
import { academicTransaction } from './academic-transaction.service';
import { audit } from '../system/audit.repository';
import { invalid,inputObject,positiveId,requiredText,enumValue,score,optionalText } from '../students/student.validation';
import { timestamp } from '../combo-registration/combo.validation';
import * as workflowRepo from './workflow.repository';
type Row=Record<string,any>;
export const dayString=(d:Date|string)=>d instanceof Date?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:d;
export const periodBounds=(p:Row)=>({start:new Date(dayString(p.StartDate)+'T00:00:00+07:00'),end:new Date(new Date(dayString(p.EndDate)+'T00:00:00+07:00').getTime()+86400000)});
export async function actualPeriod(c:PoolClient,id:number) {
 const p=await workflowRepo.actualPeriod(c,id);
 if(!p)throw invalid('Academic period not found.',404);return p;
}
export async function relativeSemester(c:PoolClient,studentId:number,targetId:number) {
 await actualPeriod(c,targetId);
 const stage=await workflowRepo.relativeSemester(c,studentId,targetId);
 if(stage===null||stage===undefined)throw invalid('Map this cohort curriculum stage (0–9) to the selected calendar semester first.',409,'ACTUAL_PATHWAY_REQUIRED');
 return stage as number;
}
// OJT202 is recommended in semester 6, but students may start OJT later if their pathway is delayed.
export async function assertOjtPathway(c:PoolClient,studentId:number,semesterId:number,requireMinimumSemester=true) {
 const term=await workflowRepo.ojtSemesterPeriod(c,semesterId);
 if(!term?.AcademicPeriodID)throw invalid('OJT semester must reference an actual academic period.',409,'OJT_PERIOD_REQUIRED');
 const target=await actualPeriod(c,term.AcademicPeriodID);
 if(target.Kind!=='SEMESTER')throw invalid('OJT must use a regular semester.',409,'OJT_PERIOD_REQUIRED');
 const relative=await relativeSemester(c,studentId,target.AcademicPeriodID);
 if(requireMinimumSemester&&relative<6)throw invalid('OJT dapat dimulai mulai semester kurikulum ke-6; mahasiswa dengan jalur tertunda dapat mengikuti OJT pada semester berikutnya.',409,'OJT_MINIMUM_SEMESTER_REQUIRED');
 return {relativeSemester:relative};
}
export async function registrationPeriod(c:PoolClient,w:Row) {
 if(!w.AcademicPeriodID)throw invalid('Configure the OJT target academic period before opening this window.',409,'REGISTRATION_PERIOD_REQUIRED');
 const target=await actualPeriod(c,w.AcademicPeriodID);
 const term=await workflowRepo.ojtSemester(c,w.OJTSemesterID);
 if(!term)throw invalid('OJT semester not found.',404);
 if(target.Kind!=='SEMESTER'||term.AcademicPeriodID!==target.AcademicPeriodID||w.RequiredRelativeSemester!==6)throw invalid('The window must match its selected calendar period; relative curriculum semester 6 is the minimum OJT pathway.',409,'REGISTRATION_PERIOD_MISMATCH');
 return target;
}
export async function saveRegistrationExceptions(_windowId:number,_body:unknown,_actor:number) {
 throw invalid('OJT registration is allowed from relative semester 6 onward; delayed students do not need a semester exception.',409,'OJT_MINIMUM_SEMESTER_REQUIRED');
}
export async function revokeRegistrationException(windowId:number,id:number,body:unknown,actor:number) {
 const b=inputObject(body,['reason']),reason=requiredText(b.reason,'reason',2000);return academicTransaction(async c=>{
 const before=await workflowRepo.registrationExceptionForUpdate(c,id,windowId);if(!before)throw invalid('Exception not found.',404);
 if(before.RevokedAt)return before;
 const after=await workflowRepo.revokeRegistrationException(c,id,actor,reason);await audit(c,actor,'OJTRegistrationExceptions',id,'REVOKE',before,after,reason);return after;
 });
}
export async function comboSchedule(c:PoolClient,periodId:number,phase:string) {
 const p=await actualPeriod(c,periodId);if((phase==='INITIAL'&&p.Kind!=='SEMESTER')||(phase==='CONFIRMATION'&&p.Kind!=='BLOCK3'))throw invalid('INITIAL must use a regular semester; CONFIRMATION must use its Block 3.',409,'COMBO_PHASE_PERIOD_MISMATCH');
 const row=await workflowRepo.comboSchedule(c,periodId,phase);
 if(!row)throw invalid('Configure the explicit combo phase schedule first.',409,'COMBO_PHASE_SCHEDULE_REQUIRED');
 const bounds=periodBounds(p);if(new Date(row.StartsAt)<bounds.start||new Date(row.EndsAt)>bounds.end)throw invalid('Combo schedule no longer fits its academic period.',409,'COMBO_PHASE_SCHEDULE_STALE');return row;
}
export async function saveComboSchedule(periodId:number,body:unknown,actor:number,existingClient?:PoolClient) {
 const b=inputObject(body,['phase','startsAt','endsAt','reason']),phase=enumValue(b.phase,['INITIAL','CONFIRMATION'],'phase'),start=timestamp(b.startsAt,'startsAt'),end=timestamp(b.endsAt,'endsAt'),reason=requiredText(b.reason,'reason',2000);
 return academicTransaction(async c=>{
 const p=await actualPeriod(c,periodId),bounds=periodBounds(p);
 if((phase==='INITIAL'&&p.Kind!=='SEMESTER')||(phase==='CONFIRMATION'&&p.Kind!=='BLOCK3'))throw invalid('The phase does not match the academic period kind.');
 if(new Date(end)<=new Date(start)||new Date(start)<bounds.start||new Date(end)>bounds.end)throw invalid('Phase dates must fall inside the academic period (Asia/Bangkok); endsAt is exclusive.');
 if(await workflowRepo.excludedComboWindows(c,periodId,phase,start,end))throw invalid('Schedule change excludes an existing window.',409);
 const before=await workflowRepo.comboSchedule(c,periodId,phase);
 const after=await workflowRepo.saveComboSchedule(c,periodId,phase,start,end,reason,actor);
 await audit(c,actor,'AcademicPeriods',periodId,'SET_COMBO_PHASE_SCHEDULE',before,after,reason);return after;
 },existingClient);
}
export async function getAssessment(c:PoolClient,semesterId:number) {
 const w=await workflowRepo.assessmentForUpdate(c,semesterId);
 if(!w)throw invalid('Configure the post-Block-3 assessment window first.',409,'OJT_ASSESSMENT_NOT_CONFIGURED');return w;
}
async function assessmentBounds(c:PoolClient,w:Row) {
 const p=await actualPeriod(c,w.BlockPeriodID);if(p.Kind!=='BLOCK3')throw invalid('Assessment must reference Block 3.');
 const parent=await actualPeriod(c,p.ParentPeriodID);
 if(parent.Kind!=='SEMESTER'||(w.AssessmentAcademicPeriodID&&w.AssessmentAcademicPeriodID!==parent.AcademicPeriodID))throw invalid('Assessment Block 3 must belong to the configured preparation semester.',409);
 if(new Date(w.OpensAt)<periodBounds(parent).end)throw invalid('Assessment must start after the full preparation semester ends.',409,'OJT_ASSESSMENT_BEFORE_SEMESTER_END');
 if(new Date(w.OpensAt)<periodBounds(p).end||new Date(w.ClosesAt)<=new Date(w.OpensAt))throw invalid('Official assessment must start after Block 3 ends.',409,'OJT_ASSESSMENT_BEFORE_BLOCK_END');
 const term=await workflowRepo.ojtSemester(c,w.OJTSemesterID);if(!term)throw invalid('OJT semester not found.',404);
 if(term.StartDate&&periodBounds(p).end>new Date(dayString(term.StartDate)+'T00:00:00+07:00'))throw invalid('Assessment Block 3 must finish on or before the OJT start date.');return p;
}
export async function saveAssessment(semesterId:number,body:unknown,actor:number,existingClient?:PoolClient) {
 const b=inputObject(body,['blockPeriodId','assessmentAcademicPeriodId','requiredRelativeSemester','opensAt','closesAt','reason']);const w={OJTSemesterID:semesterId,BlockPeriodID:positiveId(b.blockPeriodId,'blockPeriodId'),OpensAt:timestamp(b.opensAt,'opensAt'),ClosesAt:timestamp(b.closesAt,'closesAt')},reason=requiredText(b.reason,'reason',2000);
 return academicTransaction(async c=>{
 const block=await actualPeriod(c,w.BlockPeriodID);
 Object.assign(w,{AssessmentAcademicPeriodID:positiveId(b.assessmentAcademicPeriodId??block.ParentPeriodID,'assessmentAcademicPeriodId'),RequiredRelativeSemester:positiveId(b.requiredRelativeSemester??5,'requiredRelativeSemester')});
 if((w as Row).RequiredRelativeSemester!==5)throw invalid('Use student semester exceptions for nonstandard pathways; the assessment semester is 5.');
 await assessmentBounds(c,w);const before=await workflowRepo.assessmentForUpdate(c,semesterId);
 if(before&&before.Status!=='DRAFT')throw invalid('Assessment configuration is editable only in DRAFT.',409);
 const after=await workflowRepo.saveAssessment(c,semesterId,w,reason,actor);
 await workflowRepo.setAssessmentPathway(c,semesterId,(w as Row).AssessmentAcademicPeriodID,(w as Row).RequiredRelativeSemester);
 Object.assign(after,{AssessmentAcademicPeriodID:(w as Row).AssessmentAcademicPeriodID,RequiredRelativeSemester:(w as Row).RequiredRelativeSemester});
 await audit(c,actor,'OJTSemesters',semesterId,'CONFIGURE_ASSESSMENT',before,after,reason);return after;
 },existingClient);
}
export async function changeAssessment(id:number,action:'open'|'close',body:unknown,actor:number) {
 const b=inputObject(body,action==='open'?['reason','resultsFinalized','reopen','closesAt']:['reason']),reason=requiredText(b.reason,'reason',2000);
 if(action==='open'&&b.resultsFinalized!==true)throw invalid('Explicitly acknowledge resultsFinalized: true after completing Block 3 result updates.');
 return academicTransaction(async c=>{
 const w=await getAssessment(c,id),beforeSnapshot={...w};const reopening=action==='open'&&w.Status==='CLOSED';
 if(reopening&&b.reopen!==true)throw invalid('Reopening requires reopen:true, a reason and renewed finalization.',409,'ASSESSMENT_CLOSED');
 if(b.closesAt!==undefined){if(!reopening)throw invalid('A new closesAt is accepted only during an explicit reopen.');w.ClosesAt=timestamp(b.closesAt,'closesAt');}
 await assessmentBounds(c,w);const now=await workflowRepo.databaseNow(c);
 if(action==='open'&&(now<new Date(w.OpensAt)||now>=new Date(w.ClosesAt)))throw invalid('Outside the configured official assessment interval.',409,'OJT_ASSESSMENT_NOT_OPEN');
 const status=action==='open'?'OPEN':'CLOSED';if(w.Status===status)return w;if(action==='close'&&w.Status!=='OPEN')throw invalid('Only an open assessment can be closed.',409);
 const after=await workflowRepo.changeAssessment(c,id,status,actor,reason,reopening,w.ClosesAt);
 await audit(c,actor,'OJTSemesters',id,reopening?'REOPEN_ASSESSMENT':action==='open'?'OPEN_ASSESSMENT':'CLOSE_ASSESSMENT',beforeSnapshot,after,reason);return after;
 });
}
export async function assertOfficialAssessment(c:PoolClient,check:Row) {
 await assertOjtPathway(c,check.StudentID,check.OJTSemesterID);
 const w=await getAssessment(c,check.OJTSemesterID);await assessmentBounds(c,w);const now=await workflowRepo.databaseNow(c);
 if(w.Status!=='OPEN'||!w.ResultsFinalizedAt||now<new Date(w.OpensAt)||now>=new Date(w.ClosesAt))throw invalid('Official assessment is not open.',409,'OJT_ASSESSMENT_NOT_OPEN');
 const relative=await relativeSemester(c,check.StudentID,w.BlockPeriodID);
 if(relative<(w.RequiredRelativeSemester??5)&&!await workflowRepo.activeRegistrationException(c,check.OJTSemesterID,check.StudentID,relative))throw invalid('Official assessment requires relative semester 5 or later, or an approved exception for an earlier pathway.',409,'ASSESSMENT_SEMESTER_MISMATCH');
 if(new Date(check.CheckedAt)<new Date(w.ResultsFinalizedAt))throw invalid('Run a new eligibility check after Block 3 results were finalized.',409,'OJT_CHECK_BEFORE_RESULTS_FINALIZED');return w;
}
function gradeBands(value:unknown,scale:number) {
 if(!Array.isArray(value)||!value.length||value.length>30)throw invalid('gradeBands must contain 1–30 explicitly configured bands.');
 const bands=value.map(v=>{const b=inputObject(v,['minimumScore','outcome','gradePoints','grade']),minimum=score(b.minimumScore,10,'minimumScore');if(minimum===null)throw invalid('minimumScore is required.');const gp=score(b.gradePoints,4,'gradePoints');if(scale===4&&gp===null)throw invalid('Every band requires gradePoints for GPA scale 4.');return {minimumScore:minimum,outcome:enumValue(b.outcome,['PASSED','FAILED'],'outcome'),gradePoints:gp,grade:optionalText(b.grade,'grade',2)};}).sort((a,b)=>a.minimumScore-b.minimumScore);
 if(bands[0].minimumScore!==0||new Set(bands.map(b=>b.minimumScore)).size!==bands.length)throw invalid('Bands must start at 0 and have distinct minimum scores.');return bands;
}
export async function saveGradeMapping(programId:number,semesterId:number,body:unknown,actor:number) {
 const b=inputObject(body,['courseId','academicPeriodId','gradeBands','reason']),courseId=positiveId(b.courseId,'courseId'),periodId=positiveId(b.academicPeriodId,'academicPeriodId'),reason=requiredText(b.reason,'reason',2000);
 return academicTransaction(async c=>{
 const program=await workflowRepo.mappingProgram(c,programId);if(!program)throw invalid('Curriculum not found.',404);
 if((program.Status!=null&&program.Status!=='PUBLISHED')||!program.GpaScale)throw invalid('A published curriculum with an explicit GPA scale is required.',409);
 const term=await workflowRepo.ojtSemester(c,semesterId);if(!term)throw invalid('OJT semester not found.',404);
 if(!await workflowRepo.mappedOjt202Course(c,programId,courseId))throw invalid('The grade mapping must use curriculum course OJT202 in semester 6.');
 const period=await actualPeriod(c,periodId);if(period.AcademicYearID!==term.AcademicYearID||(term.StartDate&&periodBounds(period).end<=new Date(dayString(term.StartDate)+'T00:00:00+07:00')))throw invalid('Grade period must belong to the OJT academic year and must not end before OJT starts.');
 const bands=gradeBands(b.gradeBands,program.GpaScale),before=await workflowRepo.gradeMappingForUpdate(c,programId,semesterId);
 if(before&&await workflowRepo.mappingUsed(c,before.MappingID))throw invalid('A mapping used by an official OJT result is immutable.',409,'OJT_GRADE_MAPPING_IN_USE');
 const after=await workflowRepo.saveGradeMapping(c,programId,semesterId,courseId,periodId,bands,reason,actor);
 await audit(c,actor,'ProgramOJTGradeMappings',after.MappingID,'SET_OJT_GRADE_MAPPING',before,after,reason);return after;
 });
}
