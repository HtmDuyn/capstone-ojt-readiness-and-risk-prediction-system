import { randomUUID } from 'node:crypto';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { audit } from '../../system/audit.repository';
import { activeRule,confirmEligibilityWithClient,fingerprint,performEligibilityCheck } from '../checks/eligibility.service';
import * as runRepo from './eligibility-run.repository';

function ids(value:unknown,name:string) {if(value===undefined)return null;if(!Array.isArray(value)||!value.length||value.length>10000)throw invalid(`${name} must contain 1 to 10000 IDs.`);const values=value.map(v=>positiveId(v,name));if(new Set(values).size!==values.length)throw invalid(`${name} contains duplicate IDs.`);return values.sort((a,b)=>a-b);}

async function ensureFixedRule(c:import('pg').PoolClient,programId:number|null,semesterId:number,actor:number){
 if(!programId||await activeRule(c,programId,semesterId))return;
 const program=await runRepo.programPolicySource(c,programId);
 if(program?.Status!=='PUBLISHED')return;
 if(program.Credits==null)throw invalid('Thiếu mức tín chỉ xét OJT cho khung chương trình. Cấu hình ProgramEligibilityCredits trước khi xét.',409,'PROGRAM_ELIGIBILITY_CREDITS_REQUIRED');
 const minCredits=Number(program.Credits),maxUnpassed=2;
 const rule=await runRepo.createFixedRule(c,programId,minCredits,maxUnpassed,actor);
 await runRepo.activateRule(c,programId,rule.RuleSetID);
 await audit(c,actor,'OJTRuleSets',rule.RuleSetID,'PUBLISH_POLICY',null,{minCredits,maxUnpassedCourses:maxUnpassed});
}

async function batchSummary(c:import('pg').PoolClient,runId:number,semesterId:number,replayed:boolean){
 const rows=await runRepo.runChecks(c,runId);
 const items=rows.map(row=>({...row.result,studentCode:row.studentCode,fullName:row.fullName,checkId:row.checkId,checkedAt:row.checkedAt,confirmedAt:row.confirmedAt??null}));
 return {runId,ojtSemesterId:semesterId,status:'COMPLETED',total:items.length,eligible:items.filter(item=>item.status==='ELIGIBLE').length,notEligible:items.filter(item=>item.status==='NOT_ELIGIBLE').length,reviewRequired:items.filter(item=>item.status==='REVIEW_REQUIRED').length,items,replayed};
}

export async function checkBatch(body:unknown,actorId:number) {
 const b=inputObject(body,['ojtSemesterId','programIds','cohortIds','studentIds','groupCodes','idempotencyKey','confirmResults']);
 if(b.confirmResults!==undefined&&typeof b.confirmResults!=='boolean')throw invalid('confirmResults must be a boolean.');
 const confirmResults=b.confirmResults??true;
 const semesterId=positiveId(b.ojtSemesterId,'ojtSemesterId'),key=b.idempotencyKey===undefined?randomUUID():requiredText(b.idempotencyKey,'idempotencyKey',100);
 const programIds=ids(b.programIds,'programIds'),cohortIds=ids(b.cohortIds,'cohortIds'),studentIds=ids(b.studentIds,'studentIds');
 if(!programIds&&!cohortIds&&!studentIds)throw invalid('Provide programIds, cohortIds or studentIds to delimit the batch.');
 let groupCodes:string[]|null=null;if(b.groupCodes!==undefined){if(!Array.isArray(b.groupCodes)||!b.groupCodes.length||b.groupCodes.some(v=>!['A','B','C','D'].includes(v as string))||new Set(b.groupCodes).size!==b.groupCodes.length)throw invalid('groupCodes must contain distinct A, B, C or D.');groupCodes=(b.groupCodes as string[]).sort();}
 const scope={ojtSemesterId:semesterId,programIds,cohortIds,studentIds,groupCodes,...(confirmResults?{}:{confirmResults:false})},hash=fingerprint(scope);
 return academicTransaction(async c=>{
 const existing=await runRepo.runByKey(c,key);if(existing){if(existing.CreatedBy!==actorId||existing.RequestHash!==hash)throw invalid('Idempotency key belongs to a different request.',409,'IDEMPOTENCY_CONFLICT');if(existing.Status!=='COMPLETED')throw invalid('This key belongs to an unfinished legacy batch; use a new key.',409,'LEGACY_ELIGIBILITY_RUN');return batchSummary(c,existing.RunID,semesterId,true);}
 if(!(await runRepo.semesterExists(c,semesterId)))throw invalid('OJT semester not found.',404);
 for(const [kind,table,values] of [['program','TrainingPrograms',programIds],['cohort','Cohorts',cohortIds]] as const)if(values&&(await runRepo.scopeCount(c,kind,values))!==values.length)throw invalid(`${table} scope contains missing IDs.`,404);
 const scoped=await runRepo.scopedStudents(c,programIds,cohortIds,studentIds,groupCodes);
 if(studentIds&&scoped.length!==studentIds.length)throw invalid('Explicit students must exist, be active and match every scope filter.',409,'BATCH_SCOPE_MISMATCH');if(!scoped.length)throw invalid('No active students match this scope.',422,'BATCH_SCOPE_EMPTY');
 const passedIds=new Set(await runRepo.passedOjt202StudentIds(c,scoped.map(student=>student.StudentID)));
 const students=scoped.filter(student=>!passedIds.has(student.StudentID));
 if(students.length>1000)throw invalid('Limit a batch to 1000 students.',422,'BATCH_TOO_LARGE');
 for(const programId of [...new Set(students.map(student=>student.ProgramID))])await ensureFixedRule(c,programId,semesterId,actorId);
 const run=await runRepo.createRun(c,semesterId,scope,key,hash,actorId);
 await runRepo.createRunStudents(c,run.RunID,students.map(s=>s.StudentID),semesterId);
 for(const student of students){
  const check=await performEligibilityCheck(c,student.StudentID,semesterId,actorId,'BATCH',run.RunID);
  if(confirmResults&&check.status!=='REVIEW_REQUIRED'&&check.rule)await confirmEligibilityWithClient(c,check.checkId,actorId,`Xét điều kiện OJT hàng loạt: tối thiểu ${check.rule.minCredits} tín chỉ, tối đa ${check.rule.maxUnpassedCourses} môn chưa đạt.`);
  await runRepo.completeRunStudent(c,run.RunID,student.StudentID,check.checkId);
 }
 await runRepo.completeRun(c,run.RunID);
 await audit(c,actorId,'EligibilityCheckRuns',run.RunID,'CHECK_AND_UPDATE',null,{scope,total:students.length});
 return batchSummary(c,run.RunID,semesterId,false);
 });
}

// Claim and finish each item in one transaction. A process crash rolls back the claim.
export async function processEligibilityRunItems(limit=10) {
 let processed=0;for(let i=0;i<limit;i++){
 const worked=await academicTransaction(async c=>{
 const item=await runRepo.nextRunItem(c);if(!item)return false;
 await runRepo.markRunRunning(c,item.RunID);await runRepo.savepoint(c);
 try {
 const student=await runRepo.studentProgram(c,item.StudentID);if(!student||student.ProgramID!==item.ProgramID)throw invalid('Student curriculum changed after the batch was queued.',409,'BATCH_PROGRAM_CHANGED');
 const rule=item.RuleSetID?await runRepo.ruleById(c,item.RuleSetID):null;
 const check=await performEligibilityCheck(c,item.StudentID,item.OJTSemesterID,item.CreatedBy,'BATCH',item.RunID,null,rule);
 await runRepo.completeRunStudent(c,item.RunID,item.StudentID,check.checkId);await runRepo.releaseSavepoint(c);
 } catch(error:any) {
 await runRepo.rollbackSavepoint(c);
 // Database failures are retried by the worker, rather than permanently failing students.
 if((error.code&&(/^(08|40|53|57|58)/.test(error.code)||['ECONNRESET','ECONNREFUSED','ETIMEDOUT','EPIPE'].includes(error.code)))||/connection terminated|connection closed/i.test(error.message??''))throw error;
 await runRepo.failRunStudent(c,item.RunID,item.StudentID,error.errorCode??'ELIGIBILITY_ITEM_FAILED',error.statusCode?error.message:'Unable to calculate this student.');
 }
 await runRepo.finalizeRun(c,item.RunID);return true;
 });if(!worked)break;processed++;
 }return processed;
}
