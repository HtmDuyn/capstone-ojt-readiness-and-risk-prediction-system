import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { timestamp } from '../../combo-registration/combo.validation';
import { audit } from '../../system/audit.repository';
import { academicTransaction } from '../academic-transaction.service';
import * as pathwayRepo from '../calendar/pathway.repository';
import { actualPeriod,assertOjtPathway,dayString,periodBounds,relativeSemester } from '../calendar/pathway.service';
import * as registrationExceptionRepo from '../registration-exceptions/registration-exception.repository';
import type { Row } from '../resources/academic.types';
import * as assessmentWorkflowRepo from './assessment-workflow.repository';

export async function getAssessment(c:PoolClient,semesterId:number) {
 const w=await assessmentWorkflowRepo.assessmentForUpdate(c,semesterId);
 if(!w)throw invalid('Configure the post-Block-3 assessment window first.',409,'OJT_ASSESSMENT_NOT_CONFIGURED');return w;
}

async function assessmentBounds(c:PoolClient,w:Row) {
 const p=await actualPeriod(c,w.BlockPeriodID);if(p.Kind!=='BLOCK3')throw invalid('Assessment must reference Block 3.');
 const parent=await actualPeriod(c,p.ParentPeriodID);
 if(parent.Kind!=='SEMESTER'||(w.AssessmentAcademicPeriodID&&w.AssessmentAcademicPeriodID!==parent.AcademicPeriodID))throw invalid('Assessment Block 3 must belong to the configured preparation semester.',409);
 if(new Date(w.OpensAt)<periodBounds(parent).end)throw invalid('Assessment must start after the full preparation semester ends.',409,'OJT_ASSESSMENT_BEFORE_SEMESTER_END');
 if(new Date(w.OpensAt)<periodBounds(p).end||new Date(w.ClosesAt)<=new Date(w.OpensAt))throw invalid('Official assessment must start after Block 3 ends.',409,'OJT_ASSESSMENT_BEFORE_BLOCK_END');
 const term=await pathwayRepo.ojtSemester(c,w.OJTSemesterID);if(!term)throw invalid('OJT semester not found.',404);
 if(term.StartDate&&periodBounds(p).end>new Date(dayString(term.StartDate)+'T00:00:00+07:00'))throw invalid('Assessment Block 3 must finish on or before the OJT start date.');return p;
}

export async function saveAssessment(semesterId:number,body:unknown,actor:number,existingClient?:PoolClient) {
 const b=inputObject(body,['blockPeriodId','assessmentAcademicPeriodId','requiredRelativeSemester','opensAt','closesAt','reason']);const w={OJTSemesterID:semesterId,BlockPeriodID:positiveId(b.blockPeriodId,'blockPeriodId'),OpensAt:timestamp(b.opensAt,'opensAt'),ClosesAt:timestamp(b.closesAt,'closesAt')},reason=requiredText(b.reason,'reason',2000);
 return academicTransaction(async c=>{
 const block=await actualPeriod(c,w.BlockPeriodID);
 Object.assign(w,{AssessmentAcademicPeriodID:positiveId(b.assessmentAcademicPeriodId??block.ParentPeriodID,'assessmentAcademicPeriodId'),RequiredRelativeSemester:positiveId(b.requiredRelativeSemester??5,'requiredRelativeSemester')});
 if((w as Row).RequiredRelativeSemester!==5)throw invalid('Use student semester exceptions for nonstandard pathways; the assessment semester is 5.');
 await assessmentBounds(c,w);const before=await assessmentWorkflowRepo.assessmentForUpdate(c,semesterId);
 if(before&&before.Status!=='DRAFT')throw invalid('Assessment configuration is editable only in DRAFT.',409);
 const after=await assessmentWorkflowRepo.saveAssessment(c,semesterId,w,reason,actor);
 await assessmentWorkflowRepo.setAssessmentPathway(c,semesterId,(w as Row).AssessmentAcademicPeriodID,(w as Row).RequiredRelativeSemester);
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
 await assessmentBounds(c,w);const now=await assessmentWorkflowRepo.databaseNow(c);
 if(action==='open'&&(now<new Date(w.OpensAt)||now>=new Date(w.ClosesAt)))throw invalid('Outside the configured official assessment interval.',409,'OJT_ASSESSMENT_NOT_OPEN');
 const status=action==='open'?'OPEN':'CLOSED';if(w.Status===status)return w;if(action==='close'&&w.Status!=='OPEN')throw invalid('Only an open assessment can be closed.',409);
 const after=await assessmentWorkflowRepo.changeAssessment(c,id,status,actor,reason,reopening,w.ClosesAt);
 await audit(c,actor,'OJTSemesters',id,reopening?'REOPEN_ASSESSMENT':action==='open'?'OPEN_ASSESSMENT':'CLOSE_ASSESSMENT',beforeSnapshot,after,reason);return after;
 });
}

export async function assertOfficialAssessment(c:PoolClient,check:Row) {
 await assertOjtPathway(c,check.StudentID,check.OJTSemesterID);
 const w=await getAssessment(c,check.OJTSemesterID);await assessmentBounds(c,w);const now=await assessmentWorkflowRepo.databaseNow(c);
 if(w.Status!=='OPEN'||!w.ResultsFinalizedAt||now<new Date(w.OpensAt)||now>=new Date(w.ClosesAt))throw invalid('Official assessment is not open.',409,'OJT_ASSESSMENT_NOT_OPEN');
 const relative=await relativeSemester(c,check.StudentID,w.BlockPeriodID);
 if(relative<(w.RequiredRelativeSemester??5)&&!await registrationExceptionRepo.activeRegistrationException(c,check.OJTSemesterID,check.StudentID,relative))throw invalid('Official assessment requires relative semester 5 or later, or an approved exception for an earlier pathway.',409,'ASSESSMENT_SEMESTER_MISMATCH');
 if(new Date(check.CheckedAt)<new Date(w.ResultsFinalizedAt))throw invalid('Run a new eligibility check after Block 3 results were finalized.',409,'OJT_CHECK_BEFORE_RESULTS_FINALIZED');return w;
}
