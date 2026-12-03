import { readTransaction } from '../../../database/read-transaction';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { dayString } from '../../academic/calendar/pathway.service';
import { timestamp } from '../../combo-registration/combo.validation';
import { enterpriseScope } from '../../enterprise-access/enterprise-access.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import { audit } from '../../system/audit.repository';
import { postRecord,windowRecord } from '../recruitment-record.service';
import { postApi } from '../recruitment.mapper';
import { closeUnusedPositions,type Actor,type Row } from '../recruitment.repository';
import { assertRoundPhase,expireRecruitmentResponses,recruitmentSchemaReady } from '../windows/round-policy';
import * as postRepo from './post.repository';

export async function listPosts(params:Row,actor:Actor) {
 const companyId=positiveId(params.companyId,'companyId');
 const p=pagination(params,['companyId','postId','windowId','academicPeriodId','status']);
 return readTransaction(async c=>{
  const own=await enterpriseScope(c,actor);
  if(own!==null&&companyId!==null&&own!==companyId)throw invalid('This record belongs to another enterprise.',403,'FORBIDDEN');
  const {total,rows}=await postRepo.listPosts(c,{companyId:companyId??own,
   postId:params.postId===undefined?undefined:positiveId(params.postId,'postId'),
   windowId:params.windowId===undefined?undefined:positiveId(params.windowId,'windowId'),
   academicPeriodId:params.academicPeriodId===undefined?undefined:positiveId(params.academicPeriodId,'academicPeriodId'),
   status:params.status===undefined?undefined:enumValue(params.status,['DRAFT','PENDING_REVIEW','PUBLISHED','REJECTED','CLOSED','ARCHIVED'],'status'),
   enterpriseOnly:actor.roleCode==='ENTERPRISE'},p.limit,p.offset);
  return {items:await enrichListRows(c,rows.map(postApi)),total,page:p.page,limit:p.limit};
 });
}

export async function reviewPost(id:number,body:unknown,actor:Actor,close=false) {
 const b=inputObject(body,close?['reason']:['decision','reason','deadlineAt']);
 const action=close?'CLOSED':enumValue(b.decision,['PUBLISH','REJECT'],'decision')==='PUBLISH'?'PUBLISHED':'REJECTED';
 const reason=requiredText(b.reason,'reason',2000),requestedDeadline=b.deadlineAt===undefined?undefined:timestamp(b.deadlineAt,'deadlineAt');
 if(action!=='PUBLISHED'&&requestedDeadline!==undefined)throw invalid('deadlineAt is only accepted when publishing.');
 return academicTransaction(async c=>{
  const companyId=await enterpriseScope(c,actor);
  const before=await postRecord(c,id,companyId,true),deadline=requestedDeadline??before.DeadlineAt;
  if(before.Status===action&&before.ReviewReason===reason&&before.ReviewedBy===actor.userId&&(!requestedDeadline||new Date(deadline).getTime()===new Date(before.DeadlineAt).getTime()))return {...postApi(before),replayed:true};
  if(close?!['PUBLISHED','PENDING_REVIEW'].includes(before.Status):before.Status!=='PENDING_REVIEW')throw invalid('This post cannot make the requested transition.',409,'RECRUITMENT_POST_STATE_CONFLICT');
  if(action==='PUBLISHED'){
   if(!before.WindowID)throw invalid('Reconcile the legacy post with an academic recruitment window first.',409);
   const w=await windowRecord(c,before.WindowID);
   assertRoundPhase(w,'POSTING');
   if(w.CampaignID&&requestedDeadline!==undefined)throw invalid('Recruitment deadlines are immutable.',409);
   const end=new Date(new Date(dayString(w.PeriodEndDate)+'T00:00:00+07:00').getTime()+86400000);
   if(!deadline||new Date(deadline)<=w.DatabaseNow||new Date(deadline)>end||['CLOSED','ARCHIVED'].includes(w.PeriodStatus))throw invalid('Set a future vacancy deadline within an available academic semester.',409);
   if(!(await postRepo.activeEnterpriseExists(c,before.EnterpriseID)))throw invalid('An active enterprise is required.',409);
   if(!before.positions.length||before.positions.some((p:Row)=>p.status==='ARCHIVED'))throw invalid('Valid recruitment positions are required.',409);
  }
  await postRepo.reviewPost(c,id,action,actor.userId,reason,deadline);
  if(action==='PUBLISHED')await postRepo.openPostPositions(c,id);
  else await closeUnusedPositions(c,before.positions.map((position: Row) => position.id));
  const after=postApi(await postRecord(c,id,companyId));await audit(c,actor.userId,'RecruitmentPosts',id,action,postApi(before),after,reason);return after;
 });
}

export async function expireRecruitment() {
 try { return await academicTransaction(async c=>{
  if(!await recruitmentSchemaReady(c))return 0;
  await expireRecruitmentResponses(c);
  await postRepo.expireWindows(c);
  const closed=await postRepo.expirePosts(c);
  await closeUnusedPositions(c);return closed.rowCount??0;
 },undefined,'try'); }
 catch(error) {
  // A foreground import or another worker owns the calendar. Retry next tick.
  const failure = error as {code?:string;errorCode?:string};
  if(failure.code==='55P03'||failure.errorCode==='ACADEMIC_CALENDAR_BUSY')return 0;
  throw error;
 }
}
