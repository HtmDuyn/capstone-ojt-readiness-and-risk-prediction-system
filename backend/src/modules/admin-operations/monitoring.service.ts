import { inputError as invalid } from '../../shared/errors';
import { pagination } from '../../shared/validation/pagination';
import { positiveId,requiredText } from '../../shared/validation/primitives';
import { dateInput, dateRange } from '../../shared/validation/date';
import { ROLE_CODES } from '../auth/auth.types';
import { findAuditFilterOptions,findAuditLogPage,type Row } from './admin.repository';

export async function auditLogs(params:Row) {
 const p=pagination(params,['logId','userId','entityType','entityId','action','scope','roleCode','fromDate','toDate']);
 if(p.offset>2147483647)throw invalid('Pagination exceeds the allowed range.');
 if(params.scope!==undefined) {
  if(params.scope!=='ACCOUNT')throw invalid('Invalid audit log scope.');
 }
 const filters:Row={scope:params.scope};
 for(const key of ['logId','userId','entityType','entityId','action'])if(params[key]!==undefined)filters[key]=key.endsWith('Id')?positiveId(params[key],key):requiredText(params[key],key,100);
 if (params.roleCode !== undefined) {
  if (!ROLE_CODES.some(code => code === params.roleCode)) throw invalid('Invalid audit log role.');
  filters.roleCode = params.roleCode;
 }
 const fromDate = params.fromDate === undefined ? undefined : dateInput(params.fromDate, 'fromDate');
 const toDate = params.toDate === undefined ? undefined : dateInput(params.toDate, 'toDate');
 if (fromDate && toDate) dateRange(fromDate, toDate);
 const [page, options] = await Promise.all([findAuditLogPage({ ...filters, fromDate, toDate },p), findAuditFilterOptions(params.scope)]);
 return {...page,...options,items:page.items.map((row:Row)=>{
  let detail=row.detail;
  if(typeof detail==='string'){try{detail=JSON.parse(detail);}catch{/* Preserve non-JSON log text exactly as stored. */}}
  return {...row,detail};
 })};
}
