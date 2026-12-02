import { pagination, invalid } from '../../../modules/students/student.validation';
import { findAuditLogPage, findAccountActions, type Row } from '../repositories/admin.repository';

export async function auditLogs(params:Row) {
 const p=pagination(params,['logId','userId','entityType','entityId','action','scope']);
 if(p.offset>2147483647)throw invalid('Pagination exceeds the allowed range.');
 if(params.scope!==undefined) {
  if(params.scope!=='ACCOUNT')throw invalid('Invalid audit log scope.');
 }
 const page=await findAuditLogPage(params,p);
 const actions = params.scope==='ACCOUNT' ? await findAccountActions() : undefined;
 return {...page,actions,items:page.items.map((row:Row)=>{
  let detail=row.detail;
  if(typeof detail==='string'){try{detail=JSON.parse(detail);}catch{/* Preserve non-JSON log text exactly as stored. */}}
  return {...row,detail};
 })};
}
