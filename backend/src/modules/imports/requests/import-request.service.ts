import { createHash } from 'node:crypto';
import type { Actor } from '../../../shared/actor.types';
import { scheduleAccountEmailDelivery } from '../../../shared/email-wakeup';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { importCurriculum } from '../../curriculum/imports/curriculum-import.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import type { Row } from '../../student-portal/student-context.service';
import { audit } from '../../system/audit.repository';
import { importAccounts,type ImportCommitHook } from '../accounts/import.service';
import { validateImport } from '../accounts/import.validation';
import { accountBelongsToCommittedStudentImport,countImportRequests,findImportedStudents,findImportRequestById,findImportRequestByKey,findImportRequests,insertValidatedImportRequest,markImportRequestCommitted,retryStudentImportAccountEmail,type ImportKind } from './import-request.repository';
export type { ImportKind } from './import-request.repository';

const view=(r:Row,detail=false)=>({id:r.ImportID,kind:r.Kind,status:r.Status,idempotencyKey:r.IdempotencyKey,
  preview:r.Preview,result:r.Result,createdBy:r.CreatedBy,createdAt:r.CreatedAt,committedAt:r.CommittedAt,
  accountImportId:r.AccountBatchID==null?null:String(r.AccountBatchID),academicImportId:r.AcademicBatchID==null?null:String(r.AcademicBatchID),
  ...(detail?{input:r.Payload}:{})});

function staff(actor:Actor){if(!['ADMIN','ACADEMIC'].includes(actor.roleCode))throw invalid('Academic import access required.',403,'FORBIDDEN');}

export async function importRequests(kind:ImportKind,params:Row,actor:Actor,id?:number){
  staff(actor);const p=pagination(params,[]);
  return academicTransaction(async c=>{
    const total=await countImportRequests(c,kind,id);
    if(id&&!total)throw invalid('Import request not found.',404,'IMPORT_REQUEST_NOT_FOUND');
    const rows=await findImportRequests(c,kind,p.limit,p.offset,id);
    const items=await enrichListRows(c,rows.map(r=>view(r,!!id)));
    if(!id)return {items,total,page:p.page,limit:p.limit};
    const result=items[0];
    if(kind==='STUDENT'&&result.accountImportId){
      const students=await findImportedStudents(c,result.accountImportId);
      return {...result,students};
    }
    return result;
  });
}

export async function createImportRequest(kind:ImportKind,body:unknown,actor:Actor){
  staff(actor);
  const b=inputObject(body,kind==='STUDENT'?['idempotencyKey','rows']:['idempotencyKey','sourceName','courseRefs','curriculum','courses','prerequisites','combos','equivalences']);
  const key=requiredText(b.idempotencyKey,'idempotencyKey',100);
  const payload:Row=kind==='STUDENT'?validateImport({...b,kind:'STUDENT'}):b;
  const hash=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const existing=await academicTransaction(c=>findImportRequestByKey(c,kind,actor.userId,key));
  if(existing){if(existing.RequestHash!==hash)throw invalid('Import key belongs to different data.',409,'IDEMPOTENCY_CONFLICT');return {...view(existing,true),replayed:true};}
  const previewPayload={...payload,idempotencyKey:'rest-preview-'+hash.slice(0,64)};
  const preview=kind==='STUDENT'?await importAccounts(previewPayload,actor.userId,true):await importCurriculum(previewPayload,actor.userId,true);
  if((preview as Row).canCommit===false){
    const issue=(preview as Row).errors?.[0];
    throw Object.assign(invalid(issue?.message??'Dữ liệu khung chương trình không hợp lệ.',422,'CURRICULUM_IMPORT_INVALID'),{issues:(preview as Row).errors});
  }
  return academicTransaction(async c=>{
    await insertValidatedImportRequest(c,kind,key,hash,payload,preview,actor.userId);
    const row=await findImportRequestByKey(c,kind,actor.userId,key);
    if(row.RequestHash!==hash)throw invalid('Import key belongs to different data.',409,'IDEMPOTENCY_CONFLICT');
    await audit(c,actor.userId,'AcademicImportRequests',row.ImportID,'VALIDATE_IMPORT',null,{kind,total:(preview as Row).total??null});
    return view(row,true);
  });
}

export async function commitImportRequest(kind:ImportKind,body:unknown,actor:Actor){
  staff(actor);const b=inputObject(body,['id','status']);const id=positiveId(b.id);
  if(b.status!=='COMMITTED')throw invalid('Set status to COMMITTED to apply a validated import.');
  const row=await academicTransaction(c=>findImportRequestById(c,id,kind));
  if(!row)throw invalid('Import request not found.',404,'IMPORT_REQUEST_NOT_FOUND');
  if(row.CreatedBy!==actor.userId)throw invalid('Only the staff member who validated this import can commit it.',403,'IMPORT_OWNER_REQUIRED');
  if(row.Status==='COMMITTED')return {...await importRequests(kind,{},actor,id),replayed:true};
  const onCommit:ImportCommitHook=async(c,result)=>{
    await markImportRequestCommitted(c,id,result,kind);
    await audit(c,actor.userId,'AcademicImportRequests',id,'COMMIT_IMPORT',{status:'VALIDATED'},{status:'COMMITTED',result});
  };
  const payload={...row.Payload,idempotencyKey:'rest-'+kind.toLowerCase()+'-import-'+id};
  const result=kind==='STUDENT'?await importAccounts(payload,actor.userId,false,onCommit):await importCurriculum(payload,actor.userId,false,onCommit);
  if(kind==='STUDENT' && result.created > 0) scheduleAccountEmailDelivery();
  const resource=await importRequests(kind,{},actor,id);
  if('result' in resource&&'emailDelivery' in result)resource.result={...resource.result,emailDelivery:result.emailDelivery};
  return {...resource,replayed:result.replayed};
}

// Preserve the existing ADMIN-only retry policy; scope the target to this import batch.
export async function retryStudentImportEmail(id:number,body:unknown,actor:Actor){
  if(actor.roleCode!=='ADMIN')throw invalid('Only ADMIN can retry account emails.',403,'FORBIDDEN');
  const b=inputObject(body,['email']),email=requiredText(b.email,'email',100).toLowerCase();
  const result = await academicTransaction(async c=>{
    const allowed=await accountBelongsToCommittedStudentImport(c,id,email);
    if(!allowed)throw invalid('No newly created account with this email belongs to the committed import.',404,'IMPORT_ACCOUNT_NOT_FOUND');
    const emailId=await retryStudentImportAccountEmail(c,email);
    if(!emailId)throw invalid('Only unexpired failed account emails can be retried.',409,'EMAIL_NOT_RETRYABLE');
    await audit(c,actor.userId,'AcademicImportRequests',id,'RETRY_ACCOUNT_EMAIL',null,{email,emailId});
    return {id:emailId,email,status:'PENDING',studentImportId:id};
  });
  scheduleAccountEmailDelivery();
  return result;
}
