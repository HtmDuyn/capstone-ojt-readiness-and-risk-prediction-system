import type { PoolClient } from 'pg';
import { type Actor } from '../../../shared/actor.types';
import { wakeEmailAfterCommit } from '../../../shared/email-wakeup';
import { inputError as invalid } from '../../../shared/errors';
import { queueNotice } from '../../../shared/notification.service';
import { pagination } from '../../../shared/validation/pagination';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { actualPeriod,periodBounds,relativeSemester } from '../../academic/calendar/pathway.service';
import { ids,timestamp } from '../../combo-registration/combo.validation';
import { fingerprint,officialEligibilityWithClient } from '../../eligibility/checks/eligibility.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import { registrationScope,semester,validateScope } from '../../ojt-registration/windows/window.service';
import { audit } from '../../system/audit.repository';
import { summaryWithClient } from '../academic/academic.service';
import { inScope,type Row } from '../student-context.service';
import * as advisoryRepo from './advisory.repository';

function staff(actor:Actor) {if(!['ADMIN','ACADEMIC'].includes(actor.roleCode))throw invalid('Academic access required.',403,'FORBIDDEN');}

export async function schedule(periodId:number,actor:Actor,body?:unknown,existingClient?:PoolClient) {
  staff(actor);return academicTransaction(async c=>{
    const period=await actualPeriod(c,periodId);if(period.Kind!=='SEMESTER')throw invalid('Advisory schedules must reference a parent semester.');
    if(body===undefined){const row=await advisoryRepo.advisorySchedule(c,periodId);if(!row)throw invalid('Advisory schedule not found.',404);return (await enrichListRows(c,[{...row,academicPeriodId:row.AcademicPeriodID,ojtSemesterId:row.OJTSemesterID,updatedBy:row.UpdatedBy}]))[0];}
    const b=inputObject(body,['ojtSemesterId','sendAt','assessmentDeadline','scope','enabled','reason']);const sid=positiveId(b.ojtSemesterId,'ojtSemesterId'),sendAt=timestamp(b.sendAt,'sendAt'),deadline=timestamp(b.assessmentDeadline,'assessmentDeadline'),scope=registrationScope(b.scope),reason=requiredText(b.reason,'reason',2000);
    await semester(c,sid);await validateScope(c,scope);if(b.enabled!==undefined&&typeof b.enabled!=='boolean')throw invalid('enabled must be boolean.');
    const bounds=periodBounds(period);if(new Date(sendAt)<bounds.start||new Date(sendAt)>=bounds.end||new Date(deadline)<bounds.end||new Date(sendAt)>=new Date(deadline))throw invalid('Send time must be within the preparation semester; deadline must be after its end.');
    const row=await advisoryRepo.saveAdvisorySchedule(c,periodId,sid,sendAt,deadline,scope,b.enabled??true,actor.userId);await audit(c,actor.userId,'OJTAdvisorySchedules',periodId,'CONFIGURE',null,row,reason);return row;
  },existingClient);
}

export async function createAdvisoryRun(body:unknown,actor:Actor,kind:'SUMMARY'|'ELIGIBILITY') {
  staff(actor);const b=inputObject(body,['ojtSemesterId','academicPeriodId','scope','studentIds','idempotencyKey','reason']);const sid=positiveId(b.ojtSemesterId,'ojtSemesterId'),periodId=positiveId(b.academicPeriodId,'academicPeriodId'),key=requiredText(b.idempotencyKey,'idempotencyKey',100),reason=requiredText(b.reason,'reason',2000);
  const selected=b.studentIds===undefined?null:ids(b.studentIds,'studentIds',1000);if(selected&&!selected.length)throw invalid('studentIds must not be empty.');
  const scope=b.scope===undefined?{}:registrationScope(b.scope);if(!selected&&!Object.keys(scope).length)throw invalid('Select studentIds or a scope.');const request={ojtSemesterId:sid,academicPeriodId:periodId,scope,studentIds:selected,reason},hash=fingerprint({kind,...request});
  return academicTransaction(async c=>{
    const old=await advisoryRepo.runByKey(c,key);if(old){if(old.RequestHash!==hash||old.CreatedBy!==actor.userId)throw invalid('Idempotency conflict.',409);return {runId:old.RunID,status:old.Status,replayed:true};}
    await semester(c,sid);const period=await actualPeriod(c,periodId);if(period.Kind!=='SEMESTER')throw invalid('academicPeriodId must reference the preparation semester.');if(Object.keys(scope).length)await validateScope(c,scope);
    const students=(await advisoryRepo.candidateStudents(c,selected)).filter(s=>inScope(scope,s));
    if(students.length>1000)throw invalid('Narrow advisory runs to at most 1000 students.',422);if(!students.length)throw invalid('No students match this scope.',422);if(selected&&selected.length!==students.length)throw invalid('Some selected students are outside scope/inactive.',409);
    for(const s of students)if(await relativeSemester(c,s.StudentID,periodId)!==5)throw invalid('Advisory runs must target semester 5 students.',409,'ADVISORY_SEMESTER_MISMATCH');
    const run=await advisoryRepo.createRun(c,kind,key,hash,request,actor.userId);
    for(const s of students)await advisoryRepo.addRunItem(c,run.RunID,s.StudentID);await audit(c,actor.userId,'OJTAdvisoryRuns',run.RunID,'QUEUE',null,{kind,total:students.length},reason);return {runId:run.RunID,status:'PENDING',total:students.length,replayed:false};
  });
}

export async function advisoryRuns(params:Row,actor:Actor,id?:number) {
  staff(actor);return academicTransaction(async c=>{
    const paging=pagination(id?{}:params,[]);if(paging.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
    const rawData=await advisoryRepo.runPage(c,paging,id);
    const data={...rawData,items:await enrichListRows(c,rawData.items),page:paging.page,limit:paging.limit};
    if(id){
      if(!data.items.length)throw invalid('Advisory run not found.',404);
      const itemPaging=pagination(params,[]);if(itemPaging.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
      const rawItems=await advisoryRepo.itemPage(c,itemPaging,id);
      const items={...rawItems,items:await enrichListRows(c,rawItems.items),page:itemPaging.page,limit:itemPaging.limit};
      return {...data.items[0],...items};
    }
    return data;
  });
}

export async function processAdvisoryItem() {
  return academicTransaction(async c=>{
    const item=await advisoryRepo.pendingItem(c);if(!item)return false;
    await advisoryRepo.savepoint(c);try{
      const s=await advisoryRepo.activeStudent(c,item.StudentID);if(!s||s.DeletedAt||s.Status!=='ACTIVE'||s.AccountStatus!=='ACTIVE')throw invalid('Student inactive.',409,'STUDENT_INACTIVE');
      let snapshot:Row,title:string,text:string;
      if(item.Kind==='SUMMARY'){snapshot=await summaryWithClient(c,item.StudentID,item.Request.ojtSemesterId);title='Tiến độ học tập giữa kỳ 5';text=`Tín chỉ đã đạt: ${snapshot.earnedCredits}; còn thiếu: ${snapshot.missingCredits??'chờ đối soát'}; môn nợ: ${snapshot.failedCourseCount}. Môn chưa hoàn thành: ${snapshot.outstandingCourses.map((r:Row)=>r.courseCode??r.name).join(', ')}. Đây là số liệu giữa kỳ, chưa phải quyết định chính thức.`;}
      else{const official=await officialEligibilityWithClient(c,item.StudentID,item.Request.ojtSemesterId);snapshot={official,status:!official||official.isStale?'REVIEW_REQUIRED':official.status};title='Kết quả xét điều kiện OJT';text=snapshot.status==='ELIGIBLE'?'Bạn đã được xác nhận đủ điều kiện OJT.':snapshot.status==='NOT_ELIGIBLE'?'Bạn chưa đủ điều kiện OJT. Xem chi tiết tín chỉ và môn nợ.':'Hồ sơ đang chờ đối soát, chưa có kết quả chính thức còn hiệu lực.';}
      const notificationId=await queueNotice(c,{userId:s.UserID,email:s.Email,title,text,
        entityType:'OJT_ADVISORY_RUN',entityId:item.RunID,eventKey:`advisory:${item.RunID}:${item.StudentID}`,
        expiresAt:new Date(Date.now()+7*86400000)});
      await advisoryRepo.completeItem(c,item.RunID,item.StudentID,snapshot,notificationId);await advisoryRepo.releaseSavepoint(c);
    }catch(e:any){await advisoryRepo.rollbackSavepoint(c);if(e.code&&!e.statusCode)throw e;await advisoryRepo.failItem(c,item.RunID,item.StudentID,e.errorCode??'ADVISORY_FAILED');}
    await advisoryRepo.settleRun(c,item.RunID);return true;
  }).then(wakeEmailAfterCommit);
}

export async function queueDueAdvisories() {
  const schedules=await academicTransaction(c=>advisoryRepo.dueSchedules(c));
  for(const s of schedules)try{await createAdvisoryRun({ojtSemesterId:s.OJTSemesterID,academicPeriodId:s.AcademicPeriodID,scope:s.Scope,idempotencyKey:`advisory-${s.AcademicPeriodID}-v${s.Version}`,reason:'Thông báo giữa kỳ theo lịch đã cấu hình'},{userId:s.UpdatedBy,roleCode:'ACADEMIC'},'SUMMARY');}catch(e:any){console.error('Invalid advisory schedule',s.AcademicPeriodID,e.errorCode??'SCHEDULE_FAILED');}
}

export function startAdvisoryWorker() {
  let busy=false,stopped=false;const tick=async()=>{if(busy||stopped)return;busy=true;try{await queueDueAdvisories();for(let i=0;i<10&&!stopped;i++)if(!await processAdvisoryItem())break;}catch(e:any){console.error('OJT advisory worker:',e.code??e.errorCode??'ADVISORY_WORKER_FAILED');}finally{busy=false;}};const timer=setInterval(()=>void tick(),5000);timer.unref();void tick();return ()=>{stopped=true;clearInterval(timer);};
}
