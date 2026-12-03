import type { Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { positiveId } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import { advisoryRuns,createAdvisoryRun } from '../../student-portal/advisory/advisory.service';
import type { Row } from '../../student-portal/student-context.service';
import * as notificationBatchRepo from './notification-batch.repository';
import { notifyAlerts } from './notification.service';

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
      const row=await notificationBatchRepo.alertBatch(c,id);
      if(!row)throw invalid('Notification batch not found.',404);
      const total=await notificationBatchRepo.alertDeliveryCount(c,id);
      const items=await notificationBatchRepo.alertDeliveries(c,id,p.limit,p.offset);
      return {...(await enrichListRows(c,[row]))[0],id:resourceId,type,items:await enrichListRows(c,items),total,page:p.page,limit:p.limit};
    });
  }
  return academicTransaction(async c=>{
    const row=await notificationBatchRepo.notificationBatches(c,p.limit,p.offset);
    return {...row,items:await enrichListRows(c,row.items),page:p.page,limit:p.limit};
  });
}
