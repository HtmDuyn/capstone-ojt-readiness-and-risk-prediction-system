import type { Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { inputObject,positiveId } from '../../../shared/validation/primitives';
import { enrichListRows } from '../../list-context/list-context.repository';
import type { Row } from '../../student-portal/student-context.service';
import { academicTransaction } from '../academic-transaction.service';
import { changeAssessment,saveAssessment } from './assessment-workflow.service';
import * as assessmentRepo from './assessment.repository';

const assessment=(r:Row)=>({...r,id:r.OJTSemesterID,ojtSemesterId:r.OJTSemesterID,blockPeriodId:r.BlockPeriodID,
  assessmentAcademicPeriodId:r.AssessmentAcademicPeriodID,configuredBy:r.ConfiguredBy,resultsFinalizedBy:r.ResultsFinalizedBy,closedBy:r.ClosedBy});

export async function assessmentWindows(params:Row){
  const p=pagination(params,['ojtSemesterId']);const sid=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId');
  return academicTransaction(async c=>{
    const total=await assessmentRepo.assessmentWindowCount(c,sid);
    const rows=await assessmentRepo.assessmentWindowPage(c,sid,p.limit,p.offset);
    return {items:await enrichListRows(c,rows.map(assessment)),total,page:p.page,limit:p.limit};
  });
}

const assessmentFields=['blockPeriodId','assessmentAcademicPeriodId','requiredRelativeSemester','opensAt','closesAt','reason'];

export async function createAssessment(body:unknown,actor:Actor){
  const b=inputObject(body,['ojtSemesterId',...assessmentFields]),{ojtSemesterId,...input}=b,id=positiveId(ojtSemesterId,'ojtSemesterId');
  return academicTransaction(async c=>{
    if(await assessmentRepo.assessmentWindowExists(c,id))throw invalid('Assessment window already exists; use PATCH to update it.',409,'ASSESSMENT_ALREADY_EXISTS');
    return (await enrichListRows(c,[assessment(await saveAssessment(id,input,actor.userId,c))]))[0];
  });
}

export async function updateAssessment(body:unknown,actor:Actor){
  const b=inputObject(body,['id','status','resultsFinalized','reopen',...assessmentFields]),{id:raw,status,...input}=b,id=positiveId(raw);
  if(status!==undefined){
    if(!['OPEN','CLOSED'].includes(String(status)))throw invalid('status must be OPEN or CLOSED.');
    // Existing workflow validates allowed fields, finalization, timing, revisions and replay.
    return assessment(await changeAssessment(id,status==='OPEN'?'open':'close',input,actor.userId));
  }
  return academicTransaction(async c=>{
    const old=await assessmentRepo.assessmentWindow(c,id);
    if(!old)throw invalid('Assessment window not found.',404);
    const defaults={blockPeriodId:old.BlockPeriodID,assessmentAcademicPeriodId:old.AssessmentAcademicPeriodID,requiredRelativeSemester:old.RequiredRelativeSemester,opensAt:new Date(old.OpensAt).toISOString(),closesAt:new Date(old.ClosesAt).toISOString()};
    return (await enrichListRows(c,[assessment(await saveAssessment(id,{...defaults,...input},actor.userId,c))]))[0];
  });
}
