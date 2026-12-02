import { enrichListRows } from '../../shared/list-context';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { academicTransaction, audit } from '../academic/academic.repository';
import { invalid, positiveId, pagination } from '../students/student.validation';
import { academicProgressWithClient, type AcademicProgressData } from '../students/academic-progress';
import { resultSelect } from '../students/student.service';
import { assertOfficialAssessment } from '../academic/workflow-policy';
type Row=Record<string,any>;
function stable(value:any):any {if(value instanceof Date)return value.toISOString();if(Array.isArray(value))return value.map(stable).sort((a:any,b:any)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));return value;}
export const fingerprint=(value:unknown)=>createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
const ruleApi=(r:Row)=>({id:r.RuleSetID,programId:r.ProgramID,ojtSemesterId:r.OJTSemesterID,version:r.Version,name:r.Name,minCredits:Number(r.MinCredits),maxUnpassedCourses:r.MaxUnpassedCourses,debtBasis:r.DebtBasis,status:r.Status,createdBy:r.CreatedBy,createdAt:r.CreatedAt,publishedBy:r.PublishedBy,publishedAt:r.PublishedAt});
async function semester(client:PoolClient,id:number) {const r=(await client.query('SELECT * FROM "OJTSemesters" WHERE "OJTSemesterID"=$1',[id])).rows[0];if(!r)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');return r;}
export async function activeRule(client:PoolClient,programId:number|null,semesterId:number) {return (await client.query(`SELECT r.* FROM "OJTActiveRuleSets" a JOIN "OJTRuleSets" r ON r."RuleSetID"=a."RuleSetID" WHERE a."ProgramID"=$1 AND a."ScopeSemesterID" IN (0,$2) ORDER BY a."ScopeSemesterID" DESC LIMIT 1`,[programId,semesterId])).rows[0]??null;}
// The source snapshot contains academic data only; no account credentials or personal contact details.
async function inputSnapshot(c:PoolClient,studentId:number,semesterId:number,pinnedRule?:Row|null,prospectiveProgress?:Row,lockSource=true,loaded?:AcademicProgressData,knownTerm?:Row) {
 const s=(await c.query(`SELECT s."StudentID",s."ProgramID",s."Status",u."Status" AS "AccountStatus" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" WHERE s."StudentID"=$1${lockSource?' FOR UPDATE OF s,u':''}`,[studentId])).rows[0];if(!s)throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
 const term=knownTerm??await semester(c,semesterId);const rule=pinnedRule===undefined?await activeRule(c,s.ProgramID,semesterId):pinnedRule;
 const configuredCredits=(await c.query('SELECT "Credits" FROM "ProgramEligibilityCredits" WHERE "ProgramID"=$1',[s.ProgramID])).rows[0]?.Credits;
 if(configuredCredits==null)throw invalid('Thiếu mức tín chỉ xét OJT cho khung chương trình của sinh viên.',409,'PROGRAM_ELIGIBILITY_CREDITS_REQUIRED');
 if(rule)rule.MinCredits=Number(configuredCredits);
 if(rule&&(rule.ProgramID!==s.ProgramID||(rule.OJTSemesterID!==null&&rule.OJTSemesterID!==semesterId)||rule.Status!=='PUBLISHED'))throw invalid('Rule does not match the student curriculum and semester.',409,'RULE_SCOPE_CHANGED');
 const progress=prospectiveProgress??await academicProgressWithClient(c,studentId);const {computedAt,...stableProgress}=progress as Row;
 const attempts=loaded?.attempts??(await c.query(`${resultSelect} WHERE r."StudentID"=$1 ORDER BY r."ResultID"`,[studentId])).rows;
 const aliases=loaded?loaded.aliases.map(row=>({SourceCourseID:row.SourceCourseID,TargetCourseID:row.TargetCourseID})):(await c.query('SELECT "SourceCourseID","TargetCourseID" FROM "ProgramCourseEquivalences" WHERE "ProgramID"=$1 ORDER BY "SourceCourseID"',[s.ProgramID])).rows;
 const placement=(await c.query('SELECT * FROM "StudentAcademicPlacements" WHERE "StudentID"=$1',[studentId])).rows[0]??null;
 const selections=(await c.query(`SELECT sc.*,COALESCE((SELECT jsonb_agg(choice."ComboCourseID" ORDER BY choice."ComboCourseID") FROM "StudentComboCourseSelections" choice WHERE choice."SelectionID"=sc."SelectionID"),'[]'::jsonb) AS choices FROM "StudentComboSelections" sc WHERE sc."StudentID"=$1 ORDER BY sc."SelectionID"`,[studentId])).rows;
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
export async function prospectiveEligibility(c:PoolClient,studentId:number,semesterId:number,progress:Row) {return evaluateEligibility(await inputSnapshot(c,studentId,semesterId,undefined,progress));}
export async function performEligibilityCheck(c:PoolClient,studentId:number,semesterId:number,actorId:number,source='MANUAL',runId:number|null=null,eventId:number|null=null,pinnedRule?:Row|null) {
 const input=await inputSnapshot(c,studentId,semesterId,pinnedRule),result=evaluateEligibility(input),hash=fingerprint(input);
 const row=(await c.query(`INSERT INTO "EligibilityChecks" ("StudentID","OJTSemesterID","RuleSetID","RunID","ComboEventID","Source","Status","SourceHash","InputSnapshot","Result","CheckedBy") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING "CheckID","CheckedAt"`,[studentId,semesterId,result.ruleSetId,runId,eventId,source,result.status,hash,JSON.stringify(input),JSON.stringify(result),actorId])).rows[0];
 await c.query(`INSERT INTO "StudentOJTEligibility" ("StudentID","OJTSemesterID","Status","CheckedDate","CheckedBy","MissingCredits","MissingCoursesNote","Details") VALUES ($1,$2,$3,now(),$4,$5,$6,$7) ON CONFLICT ("StudentID","OJTSemesterID") DO UPDATE SET "Status"=EXCLUDED."Status","CheckedDate"=now(),"CheckedBy"=EXCLUDED."CheckedBy","MissingCredits"=EXCLUDED."MissingCredits","MissingCoursesNote"=EXCLUDED."MissingCoursesNote","Details"=EXCLUDED."Details"`,[studentId,semesterId,result.status,actorId,result.missingCredits,result.unpassedCourses.map(r=>r.courseCode).join(',').slice(0,1000),JSON.stringify({...result,checkId:row.CheckID})]);
 return {checkId:row.CheckID,checkedAt:row.CheckedAt,...result};
}
const checkApi=(r:Row)=>({checkId:r.CheckID,source:r.Source,runId:r.RunID,checkedBy:r.CheckedBy,checkedAt:r.CheckedAt,...r.Result,confirmation:r.ConfirmedAt?{confirmedBy:r.ConfirmedBy,confirmedAt:r.ConfirmedAt,reason:r.Reason,assessment:r.AssessmentSnapshot}:null});
const checkSelect=`SELECT e.*,f."ConfirmedBy",f."ConfirmedAt",f."Reason",f."AssessmentSnapshot" FROM "EligibilityChecks" e LEFT JOIN "EligibilityConfirmations" f ON f."CheckID"=e."CheckID"`;
export async function history(id:number,params:Row,existingClient?:PoolClient) {const p=pagination(params,['ojtSemesterId']);const sid=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId');return academicTransaction(async c=>{if(!(await c.query('SELECT 1 FROM "Students" WHERE "StudentID"=$1',[id])).rowCount)throw invalid('Student not found.',404);const where='WHERE e."StudentID"=$1 AND ($2::int IS NULL OR e."OJTSemesterID"=$2)';const total=(await c.query(`SELECT count(*)::int AS n FROM "EligibilityChecks" e ${where}`,[id,sid])).rows[0].n;const rows=(await c.query(`${checkSelect} ${where} ORDER BY e."CheckID" DESC LIMIT $3 OFFSET $4`,[id,sid,p.limit,p.offset])).rows;return {items:await enrichListRows(c,rows.map(checkApi)),total,page:p.page,limit:p.limit};},existingClient);}
async function assessmentCurrent(c:PoolClient,row:Row){
 const w=(await c.query('SELECT "Revision" FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1',[row.OJTSemesterID])).rows[0];
 return !!w&&!!row.AssessmentSnapshot?.ResultsFinalizedAt&&(row.AssessmentSnapshot?.Revision??1)===w.Revision;
}

export async function eligibility(id:number,params:Row,existingClient?:PoolClient,progress?:Row,loaded?:AcademicProgressData) {
 for(const key of Object.keys(params))if(key!=='ojtSemesterId')throw invalid(`Unknown query parameter: ${key}.`);
 const selected=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId');
 return academicTransaction(async c=>{
  const scope=await c.query(`SELECT term.* FROM "Students" student
    LEFT JOIN "OJTSemesters" term ON ($2::int IS NULL OR term."OJTSemesterID"=$2)
    WHERE student."StudentID"=$1 AND student."DeletedAt" IS NULL ORDER BY term."OJTSemesterID" DESC`,[id,selected]);
  if(!scope.rows.length)throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
  const semesters=scope.rows.filter(term=>term.OJTSemesterID!==null);
  if(selected&&!semesters.length)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
  const items:Row[]=[];
  for(const term of semesters){
   const sid=term.OJTSemesterID,input=await inputSnapshot(c,id,sid,undefined,progress,!existingClient,loaded,term),hash=fingerprint(input);
   const scopedChecks=checkSelect+' WHERE e."StudentID"=$1 AND e."OJTSemesterID"=$2';
   const checks=await c.query(`SELECT latest.*,false AS official FROM (
     ${scopedChecks} ORDER BY e."CheckID" DESC LIMIT 1) latest
     UNION ALL SELECT confirmed.*,true AS official FROM (
     ${scopedChecks} AND f."CheckID" IS NOT NULL ORDER BY f."ConfirmedAt" DESC,e."CheckID" DESC LIMIT 1) confirmed`,[id,sid]);
   const latest=checks.rows.find(row=>!row.official),official=checks.rows.find(row=>row.official);
   items.push({studentId:id,ojtSemesterId:sid,current:evaluateEligibility(input),latest:latest?{...checkApi(latest),isStale:latest.SourceHash!==hash}:null,official:official?{...checkApi(official),isStale:official.SourceHash!==hash||!await assessmentCurrent(c,official)}:null});
  }
  const enriched=await enrichListRows(c,items);
  return selected?enriched[0]:{studentId:id,total:enriched.length,items:enriched};
 },existingClient);
}
export async function confirmEligibilityWithClient(c:PoolClient,id:number,actor:number,reason:string) {const r=(await c.query(`${checkSelect} WHERE e."CheckID"=$1`,[id])).rows[0];if(!r)throw invalid('Eligibility check not found.',404);if(r.Status==='REVIEW_REQUIRED')throw invalid('Resolve missing configuration before official confirmation.',409,'ELIGIBILITY_REVIEW_REQUIRED');const input=await inputSnapshot(c,r.StudentID,r.OJTSemesterID);if(fingerprint(input)!==r.SourceHash)throw invalid('Academic data or active rules changed. Run a new check.',409,'ELIGIBILITY_CHECK_STALE');if(r.ConfirmedAt){if(r.ConfirmedBy===actor&&r.Reason===reason)return checkApi(r);throw invalid('This check has already been confirmed.',409,'ELIGIBILITY_ALREADY_CONFIRMED');}
 const assessment=await assertOfficialAssessment(c,r);
 const newer=(await c.query(`SELECT 1 FROM "EligibilityChecks" e JOIN "EligibilityConfirmations" f ON f."CheckID"=e."CheckID" WHERE e."StudentID"=$1 AND e."OJTSemesterID"=$2 AND e."CheckID">$3`,[r.StudentID,r.OJTSemesterID,id])).rowCount;if(newer)throw invalid('A newer check is already official.',409,'NEWER_OFFICIAL_CHECK');
 await c.query('INSERT INTO "EligibilityConfirmations" ("CheckID","ConfirmedBy","Reason","AssessmentSnapshot") VALUES ($1,$2,$3,$4)',[id,actor,reason,JSON.stringify(assessment)]);await audit(c,actor,'EligibilityChecks',id,'CONFIRM',null,{status:r.Status,reason});return checkApi((await c.query(`${checkSelect} WHERE e."CheckID"=$1`,[id])).rows[0]);}

// Share the same current-source comparison with registration approval and handoff transactions.
export async function officialEligibilityWithClient(c:PoolClient,studentId:number,semesterId:number,options:{lockSource?:boolean;progress?:Row}={}) {
 const row=(await c.query(`${checkSelect} WHERE e."StudentID"=$1 AND e."OJTSemesterID"=$2 AND f."CheckID" IS NOT NULL ORDER BY f."ConfirmedAt" DESC,e."CheckID" DESC LIMIT 1`,[studentId,semesterId])).rows[0];
 if(!row)return null;
 const input=await inputSnapshot(c,studentId,semesterId,undefined,options.progress,options.lockSource??true);
 return {...checkApi(row),isStale:row.SourceHash!==fingerprint(input)||!await assessmentCurrent(c,row),programId:input.student.ProgramID};
}
