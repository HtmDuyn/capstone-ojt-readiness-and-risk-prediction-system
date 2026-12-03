import { pagination, invalid, positiveId, requiredText } from '../students/student.validation';
import { findAuditLogPage, findAccountActions, type Row } from './admin.repository';

export async function auditLogs(params:Row) {
 const p=pagination(params,['logId','userId','entityType','entityId','action','scope']);
 if(p.offset>2147483647)throw invalid('Pagination exceeds the allowed range.');
 if(params.scope!==undefined) {
  if(params.scope!=='ACCOUNT')throw invalid('Invalid audit log scope.');
 }
 const filters:Row={scope:params.scope};
 for(const key of ['logId','userId','entityType','entityId','action'])if(params[key]!==undefined)filters[key]=key.endsWith('Id')?positiveId(params[key],key):requiredText(params[key],key,100);
 const page=await findAuditLogPage(filters,p);
 const actions = params.scope==='ACCOUNT' ? await findAccountActions() : undefined;
 return {...page,actions,items:page.items.map((row:Row)=>{
  let detail=row.detail;
  if(typeof detail==='string'){try{detail=JSON.parse(detail);}catch{/* Preserve non-JSON log text exactly as stored. */}}
  return {...row,detail};
 })};
}
