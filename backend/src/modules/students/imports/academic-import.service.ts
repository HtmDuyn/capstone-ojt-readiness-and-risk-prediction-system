import type { PoolClient } from 'pg';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { createAcademicImportBatch,createAcademicImportRow,listAcademicImportHistory } from './academic-import.repository';

const fields=['studentCode','courseCode','academicPeriodId','attemptNumber','status','score','grade','gradePoints','sourceReference'];

export function safeRow(row: unknown, kind='COURSE_RESULT') {
  if (!row || typeof row!=='object' || Array.isArray(row)) return { invalidRow:true };
  const allowed=kind==='STUDENT'?['code','email','fullName']:kind==='CURRICULUM'?['code','name','version','majorId','totalCredits','effectiveYear','gpaScale']:fields;
  return Object.fromEntries(Object.entries(row).filter(([k])=>allowed.includes(k)));
}

export async function saveHistory(client: PoolClient, input: {kind:string; key?:string|null; hash?:string|null; sourceName?:string|null; status:string; summary:unknown; sourceAccountBatchId?:string|null; curriculumId?:number}, actorId:number, rows: {raw:unknown; normalized?:unknown; status:string; errors?:unknown[]; resultId?:number}[]) {
  const id=(await createAcademicImportBatch(client, [input.kind,input.key??null,input.hash??null,input.sourceName??null,actorId,input.status,JSON.stringify(input.summary),input.sourceAccountBatchId??null,input.curriculumId??null])).rows[0].BatchID as string;
  for (let i=0;i<rows.length;i++) { const r=rows[i]; await createAcademicImportRow(client, [id,i+1,JSON.stringify(r.raw),r.normalized?JSON.stringify(r.normalized):null,r.status,JSON.stringify(r.errors??[]),r.resultId??null]); }
  return id;
}

export async function recordRejected(body: any,actorId:number,kind:string,error:any,rows?:any[]) {
  // Error history never stores arbitrary user fields or temporary passwords.
  const rawRows=kind==='CURRICULUM'?[body?.curriculum]:Array.isArray(body?.rows)?body.rows.slice(0,1000):[];
  return academicTransaction(client=>saveHistory(client,{kind,key:typeof body?.idempotencyKey==='string'?body.idempotencyKey.slice(0,100):null,status:error.statusCode>=500?'FAILED':'REJECTED',summary:{message:error.statusCode>=500?'Import failed.':error.message,errorCode:error.errorCode??'IMPORT_REJECTED'}},actorId,rawRows.map((r:unknown,i:number)=>({raw:safeRow(r,kind),status:'REJECTED',errors:rows?.[i]?.errors?.length?rows[i].errors:[{code:'BATCH_REJECTED',message:error.statusCode>=500?'Import failed.':error.message}]}))));
}

export async function importHistory(params:Record<string,unknown>) {
  const p=pagination(params,['kind','status']);
  const kind=params.kind===undefined?undefined:enumValue(params.kind,['STUDENT','COURSE_RESULT','CURRICULUM'],'kind');
  const status=params.status===undefined?undefined:enumValue(params.status,['COMPLETED','REJECTED','FAILED'],'status');
  const row=await listAcademicImportHistory({kind,status},p.limit,p.offset);
  return {...row,page:p.page,limit:p.limit};
}
