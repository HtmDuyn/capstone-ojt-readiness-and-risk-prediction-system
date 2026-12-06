import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { positiveId } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { assertOfficialAssessment } from '../../academic/assessment/assessment-workflow.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import { academicProgressWithClient,type AcademicProgressData } from '../../students/progress/academic-progress';
import { audit } from '../../system/audit.repository';
import * as eligibilityRepo from './eligibility.repository';

type Row=Record<string,any>;

function stable(value:any):any {if(value instanceof Date)return value.toISOString();if(Array.isArray(value))return value.map(stable).sort((a:any,b:any)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));return value;}

export const fingerprint=(value:unknown)=>createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');

const ruleApi=(r:Row)=>({id:r.RuleSetID,programId:r.ProgramID,ojtSemesterId:r.OJTSemesterID,version:r.Version,name:r.Name,minCredits:Number(r.MinCredits),maxUnpassedCourses:r.MaxUnpassedCourses,debtBasis:r.DebtBasis,status:r.Status,createdBy:r.CreatedBy,createdAt:r.CreatedAt,publishedBy:r.PublishedBy,publishedAt:r.PublishedAt});

async function semester(client:PoolClient,id:number) {const r=await eligibilityRepo.semester(client,id);if(!r)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');return r;}

export const activeRule=eligibilityRepo.activeRule;

// The source snapshot contains academic data only; no account credentials or personal contact details.
async function inputSnapshot(c:PoolClient,studentId:number,semesterId:number,pinnedRule?:Row|null,prospectiveProgress?:Row,lockSource=true,loaded?:AcademicProgressData,knownTerm?:Row) {
 const s=await eligibilityRepo.snapshotStudent(c,studentId,lockSource);if(!s)throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
 const term=knownTerm??await semester(c,semesterId);const rule=pinnedRule===undefined?await activeRule(c,s.ProgramID,semesterId):pinnedRule;
 const configuredCredits=await eligibilityRepo.programEligibilityCredits(c,s.ProgramID);
 if(configuredCredits==null)throw invalid('Thiếu mức tín chỉ xét OJT cho khung chương trình của sinh viên.',409,'PROGRAM_ELIGIBILITY_CREDITS_REQUIRED');
 if(rule)rule.MinCredits=Number(configuredCredits);
 if(rule&&(rule.ProgramID!==s.ProgramID||(rule.OJTSemesterID!==null&&rule.OJTSemesterID!==semesterId)||rule.Status!=='PUBLISHED'))throw invalid('Rule does not match the student curriculum and semester.',409,'RULE_SCOPE_CHANGED');
 const progress=prospectiveProgress??await academicProgressWithClient(c,studentId);const {computedAt,...stableProgress}=progress as Row;
 const attempts=loaded?.attempts??await eligibilityRepo.studentAttempts(c,studentId);
 const aliases=loaded?loaded.aliases.map(row=>({SourceCourseID:row.SourceCourseID,TargetCourseID:row.TargetCourseID})):await eligibilityRepo.courseEquivalences(c,s.ProgramID);
 const placement=await eligibilityRepo.studentPlacement(c,studentId);
 const selections=await eligibilityRepo.studentSelections(c,studentId);
 return {student:s,semester:term,rule,progress:stableProgress,attempts,aliases,placement,selections};
}

export function evaluateEligibility(input:Row) {
 const {student,rule,progress,attempts,aliases}=input;const reasons:string[]=[];
 const mapping=new Map<number,number>(aliases.map((a:Row)=>[a.SourceCourseID,a.TargetCourseID]));
 const canonical=(id:number)=>{const seen=new Set<number>();while(mapping.has(id)){if(seen.has(id))return -1;seen.add(id);id=mapping.get(id)!;}return id;};
 const groups=new Map<number,Row[]>();
 for(const r of attempts){const key=canonical(r.courseId);if(key>0)groups.set(key,[...(groups.get(key)??[]),r]);}
 const unpassedCourses=[...groups].filter(([,rows])=>rows.some(r=>r.status==='FAILED')&&!rows.some(r=>['PASSED','RECOGNIZED'].includes(r.status))).map(([id,rows])=>({courseId:id,courseCode:rows.find(r=>r.courseId===id)?.courseCode??rows[0].courseCode,resultIds:rows.map(r=>r.id)})).sort((a,b)=>a.courseId-b.courseId);
 if(!rule)reasons.push('OJT_RULE_NOT_PUBLISHED');
 if(student.Status!=='ACTIVE'||student.AccountStatus!=='ACTIVE')reasons.push('STUDENT_NOT_ACTIVE');
 const rawEligibleCredits=progress.credits.historyOjtEarned??progress.credits.ojtEarned??progress.credits.earned;
 const eligibleCredits=Number.isFinite(Number(rawEligibleCredits))?Math.max(0,Number(rawEligibleCredits)):0;
 const missingCredits=rule?Math.max(0,Math.round((Number(rule.MinCredits)-eligibleCredits)*100)/100):null;
 let status='REVIEW_REQUIRED';if(!reasons.length){if(missingCredits!>0)reasons.push('MIN_CREDITS_NOT_MET');if(rule.MaxUnpassedCourses!=null&&unpassedCourses.length>rule.MaxUnpassedCourses)reasons.push('MAX_UNPASSED_COURSES_EXCEEDED');status=reasons.length?'NOT_ELIGIBLE':'ELIGIBLE';}
 return {studentId:student.StudentID,ojtSemesterId:input.semester.OJTSemesterID,status,ruleSetId:rule?.RuleSetID??null,rule:rule?ruleApi(rule):null,earnedCredits:eligibleCredits,missingCredits,unpassedCourseCount:unpassedCourses.length,unpassedCourses,excessUnpassedCourses:rule?.MaxUnpassedCourses!=null?Math.max(0,unpassedCourses.length-rule.MaxUnpassedCourses):null,reasons,academicIssues:[]};
}

export async function prospectiveEligibility(c:PoolClient,studentId:number,semesterId:number,progress:Row) {
 if(await eligibilityRepo.hasPassedOjt202(c,studentId))throw invalid('Sinh viên đã đạt OJT202 ở lần học mới nhất, không xét lại điều kiện OJT.',409,'OJT202_ALREADY_PASSED');
 return evaluateEligibility(await inputSnapshot(c,studentId,semesterId,undefined,progress));
}

export async function performEligibilityCheck(c:PoolClient,studentId:number,semesterId:number,actorId:number,source='MANUAL',runId:number|null=null,eventId:number|null=null,pinnedRule?:Row|null) {
 if(await eligibilityRepo.hasPassedOjt202(c,studentId))throw invalid('Sinh viên đã đạt OJT202 ở lần học mới nhất, không xét lại điều kiện OJT.',409,'OJT202_ALREADY_PASSED');
 const input=await inputSnapshot(c,studentId,semesterId,pinnedRule),result=evaluateEligibility(input),hash=fingerprint(input);
 const row=await eligibilityRepo.createCheck(c,[studentId,semesterId,result.ruleSetId,runId,eventId,source,result.status,hash,JSON.stringify(input),JSON.stringify(result),actorId]);
 await eligibilityRepo.upsertStudentEligibility(c,[studentId,semesterId,result.status,actorId,result.missingCredits,result.unpassedCourses.map(r=>r.courseCode).join(',').slice(0,1000),JSON.stringify({...result,checkId:row.CheckID})]);
 return {checkId:row.CheckID,checkedAt:row.CheckedAt,...result};
}

const checkApi=(r:Row)=>({checkId:r.CheckID,source:r.Source,runId:r.RunID,checkedBy:r.CheckedBy,checkedAt:r.CheckedAt,...r.Result,confirmation:r.ConfirmedAt?{confirmedBy:r.ConfirmedBy,confirmedAt:r.ConfirmedAt,reason:r.Reason,assessment:r.AssessmentSnapshot}:null});

export async function history(id:number,params:Row,existingClient?:PoolClient) {const p=pagination(params,['ojtSemesterId']);const sid=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId');return academicTransaction(async c=>{if(!(await eligibilityRepo.studentExists(c,id)))throw invalid('Student not found.',404);const total=await eligibilityRepo.historyCount(c,id,sid);const rows=await eligibilityRepo.historyPage(c,id,sid,p.limit,p.offset);return {items:await enrichListRows(c,rows.map(checkApi)),total,page:p.page,limit:p.limit};},existingClient);}

async function assessmentCurrent(c:PoolClient,row:Row){
 const w=await eligibilityRepo.assessmentRevision(c,row.OJTSemesterID);
 return !!w&&!!row.AssessmentSnapshot?.ResultsFinalizedAt&&(row.AssessmentSnapshot?.Revision??1)===w.Revision;
}

export async function eligibility(id:number,params:Row,existingClient?:PoolClient,progress?:Row,loaded?:AcademicProgressData) {
 for(const key of Object.keys(params))if(key!=='ojtSemesterId')throw invalid(`Unknown query parameter: ${key}.`);
 const selected=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId');
 return academicTransaction(async c=>{
  const scope=await eligibilityRepo.studentSemesters(c,id,selected);
  if(!scope.length)throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
  const semesters=scope.filter(term=>term.OJTSemesterID!==null);
  if(selected&&!semesters.length)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
  const items:Row[]=[];
  for(const term of semesters){
   const sid=term.OJTSemesterID,input=await inputSnapshot(c,id,sid,undefined,progress,!existingClient,loaded,term),hash=fingerprint(input);
   const checks=await eligibilityRepo.latestAndOfficialChecks(c,id,sid);
   const latest=checks.find(row=>!row.official),official=checks.find(row=>row.official);
   items.push({studentId:id,ojtSemesterId:sid,current:evaluateEligibility(input),latest:latest?{...checkApi(latest),isStale:latest.SourceHash!==hash}:null,official:official?{...checkApi(official),isStale:official.SourceHash!==hash||!await assessmentCurrent(c,official)}:null});
  }
  const enriched=await enrichListRows(c,items);
  return selected?enriched[0]:{studentId:id,total:enriched.length,items:enriched};
 },existingClient);
}

export async function confirmEligibilityWithClient(c:PoolClient,id:number,actor:number,reason:string) {const r=await eligibilityRepo.checkById(c,id);if(!r)throw invalid('Eligibility check not found.',404);if(await eligibilityRepo.hasPassedOjt202(c,r.StudentID))throw invalid('Sinh viên đã đạt OJT202 ở lần học mới nhất, không xét lại điều kiện OJT.',409,'OJT202_ALREADY_PASSED');if(r.Status==='REVIEW_REQUIRED')throw invalid('Resolve missing configuration before official confirmation.',409,'ELIGIBILITY_REVIEW_REQUIRED');const input=await inputSnapshot(c,r.StudentID,r.OJTSemesterID);if(fingerprint(input)!==r.SourceHash)throw invalid('Academic data or active rules changed. Run a new check.',409,'ELIGIBILITY_CHECK_STALE');if(r.ConfirmedAt){if(r.ConfirmedBy===actor&&r.Reason===reason)return checkApi(r);throw invalid('This check has already been confirmed.',409,'ELIGIBILITY_ALREADY_CONFIRMED');}
 const assessment=await assertOfficialAssessment(c,r);
 const newer=await eligibilityRepo.newerOfficialCheck(c,r.StudentID,r.OJTSemesterID,id);if(newer)throw invalid('A newer check is already official.',409,'NEWER_OFFICIAL_CHECK');
 await eligibilityRepo.confirmCheck(c,id,actor,reason,assessment);await audit(c,actor,'EligibilityChecks',id,'CONFIRM',null,{status:r.Status,reason});return checkApi(await eligibilityRepo.checkById(c,id));}

// Share the same current-source comparison with registration approval and handoff transactions.
export async function officialEligibilityWithClient(c:PoolClient,studentId:number,semesterId:number,options:{lockSource?:boolean;progress?:Row}={}) {
 const row=await eligibilityRepo.officialCheck(c,studentId,semesterId);
 if(!row)return null;
 const input=await inputSnapshot(c,studentId,semesterId,undefined,options.progress,options.lockSource??true);
 return {...checkApi(row),isStale:row.SourceHash!==fingerprint(input)||!await assessmentCurrent(c,row),programId:input.student.ProgramID};
}
