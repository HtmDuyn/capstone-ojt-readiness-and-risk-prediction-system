import { academicTransaction } from './academic-transaction.service';
import { saveAssessment,changeAssessment } from './workflow-policy';
import { inputObject,positiveId,pagination,invalid } from '../students/student.validation';
import { enrichListRows } from '../list-context/list-context.repository';
import { notifyAlerts } from '../academic-reporting/notification.service';
import { createAdvisoryRun,advisoryRuns } from '../student-portal/advisory.service';
import type { Actor,Row } from '../student-portal/shared';
import * as restRepo from './rest-resource.repository';

const assessment=(r:Row)=>({...r,id:r.OJTSemesterID,ojtSemesterId:r.OJTSemesterID,blockPeriodId:r.BlockPeriodID,
  assessmentAcademicPeriodId:r.AssessmentAcademicPeriodID,configuredBy:r.ConfiguredBy,resultsFinalizedBy:r.ResultsFinalizedBy,closedBy:r.ClosedBy});
export async function assessmentWindows(params:Row){
  const p=pagination(params,['ojtSemesterId']);const sid=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId');
  return academicTransaction(async c=>{
    const total=await restRepo.assessmentWindowCount(c,sid);
    const rows=await restRepo.assessmentWindowPage(c,sid,p.limit,p.offset);
    return {items:await enrichListRows(c,rows.map(assessment)),total,page:p.page,limit:p.limit};
  });
}
const assessmentFields=['blockPeriodId','assessmentAcademicPeriodId','requiredRelativeSemester','opensAt','closesAt','reason'];
export async function createAssessment(body:unknown,actor:Actor){
  const b=inputObject(body,['ojtSemesterId',...assessmentFields]),{ojtSemesterId,...input}=b,id=positiveId(ojtSemesterId,'ojtSemesterId');
  return academicTransaction(async c=>{
    if(await restRepo.assessmentWindowExists(c,id))throw invalid('Assessment window already exists; use PATCH to update it.',409,'ASSESSMENT_ALREADY_EXISTS');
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
    const old=await restRepo.assessmentWindow(c,id);
    if(!old)throw invalid('Assessment window not found.',404);
    const defaults={blockPeriodId:old.BlockPeriodID,assessmentAcademicPeriodId:old.AssessmentAcademicPeriodID,requiredRelativeSemester:old.RequiredRelativeSemester,opensAt:new Date(old.OpensAt).toISOString(),closesAt:new Date(old.ClosesAt).toISOString()};
    return (await enrichListRows(c,[assessment(await saveAssessment(id,{...defaults,...input},actor.userId,c))]))[0];
  });
}
export async function semesters(params:Row,id?:number){
  const p=pagination(params,[]);
  const data=await academicTransaction(async c=>{
    const total=await restRepo.semesterCount(c,id??null);
    if(id&&!total)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
    const rows=await restRepo.semesterPage(c,id??null,id?1:p.limit,id?0:p.offset);
    return {items:await enrichListRows(c,rows),total,page:p.page,limit:p.limit};
  });
  return id?data.items[0]:data;
}
export async function createNotification(body:unknown,actor:Actor){
  if(!body||typeof body!=='object'||Array.isArray(body))throw invalid('Provide a JSON object.');
  const {type,...input}=body as Row;
  if(type==='ALERT'){const result=await notifyAlerts(input,actor.userId);return {...result,id:'ALERT-'+result.batchId,type};}
  if(type==='SUMMARY'||type==='ELIGIBILITY'){const result=await createAdvisoryRun(input,actor,type);return {...result,id:type+'-'+result.runId,type};}
  throw invalid('type must be ALERT, SUMMARY or ELIGIBILITY.');
}
export async function notifications(params:Row,actor:Actor,resourceId?:string){
  const p=pagination(params,[]);
  if(resourceId){
    const match=/^(ALERT|SUMMARY|ELIGIBILITY)-([1-9]\d*)$/.exec(resourceId);
    if(!match)throw invalid('Notification ID must be ALERT-id, SUMMARY-id or ELIGIBILITY-id.');
    const type=match[1],id=positiveId(match[2]);
    if(type!=='ALERT'){
      const data=await advisoryRuns(params,actor,id);
      if(data.kind!==type)throw invalid('Notification batch not found.',404);
      return {...data,id:resourceId,type};
    }
    return academicTransaction(async c=>{
      const row=await restRepo.alertBatch(c,id);
      if(!row)throw invalid('Notification batch not found.',404);
      const total=await restRepo.alertDeliveryCount(c,id);
      const items=await restRepo.alertDeliveries(c,id,p.limit,p.offset);
      return {...(await enrichListRows(c,[row]))[0],id:resourceId,type,items:await enrichListRows(c,items),total,page:p.page,limit:p.limit};
    });
  }
  return academicTransaction(async c=>{
    const row=await restRepo.notificationBatches(c,p.limit,p.offset);
    return {...row,items:await enrichListRows(c,row.items),page:p.page,limit:p.limit};
  });
}
