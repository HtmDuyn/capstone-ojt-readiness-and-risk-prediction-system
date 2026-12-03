import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId } from '../../../shared/validation/primitives';
import { timestamp } from '../../combo-registration/combo.validation';
import { evaluateEligibility,fingerprint } from '../../eligibility/checks/eligibility.service';
import { calculateProgress,isExcludedFromOjtCredits } from '../../students/progress/academic-progress';
import { loadReadReportSources,loadReportSource } from './report-source.service';
import type { ReportSource,Row } from './report.repository';
export type { Row } from './report.repository';

export const scopeKeys=['ojtSemesterId','programId','cohortId','majorId','comboId','groupCode','academicPeriodId','assessmentDeadline'];

export function filters(params:Row,extra:string[]=[],requireSemester=true) {pagination(params,[...scopeKeys,...extra]);const scope:Row={};for(const k of ['ojtSemesterId','programId','cohortId','majorId','comboId','academicPeriodId'])if(params[k]!==undefined)scope[k]=positiveId(params[k],k);if(requireSemester&&!scope.ojtSemesterId)throw invalid('ojtSemesterId is required.');if(params.groupCode!==undefined)scope.groupCode=enumValue(params.groupCode,['A','B','C','D'],'groupCode');if(params.assessmentDeadline!==undefined)scope.assessmentDeadline=timestamp(params.assessmentDeadline,'assessmentDeadline');return scope;}

export function requirePeriod(scope:Row,deadline=false) {if(!scope.academicPeriodId)throw invalid('academicPeriodId is required to determine courses due for the actual student pathway.');if(deadline&&!scope.assessmentDeadline)throw invalid('assessmentDeadline is required; a registration deadline is not assumed to be an assessment deadline.');}

export function academicAlertTypes(evaluation:Row,creditComplete:boolean,due:Row[],alternatives:Row[]) {
 const types:string[]=[];if(evaluation.missingCredits!==null&&evaluation.missingCredits>0&&creditComplete)types.push('CREDIT_SHORTFALL');
 if(due.some(r=>r.needsEnrollment)||alternatives.length)types.push('MISSING_REQUIRED_COURSES');return types;
}

// Fetch each relation once for the whole scope. The calculation and source fingerprint are shared with eligibility checks.
export async function report(c:PoolClient,scope:Row,selectedIds?:number[],lockSource=true) {
 return calculateReport(scope, await loadReportSource(c,scope,selectedIds,lockSource));
}

export async function readScopeReports(client: PoolClient, scopes: Row[]) {
 const sources = await loadReadReportSources(client, scopes);
 return scopes.map((scope, index) => calculateReport(scope, sources[index]));
}

// Keep the same calculation for single-scope writes and batched read scopes.
function calculateReport(scope: Row, source: ReportSource) {
 const {term,periods,period,students,programs,courses,attempts,aliases,policies,placements,selections,options,invalidGroups,weights,rules,official,catalog,combos,names,majors}=source;
 const grouped=(rows:Row[],key:string)=>{const map=new Map<any,Row[]>();for(const row of rows){const id=row[key];if(!map.has(id))map.set(id,[]);map.get(id)!.push(row);}return map;};
 const pcByProgram=grouped(courses,'ProgramID'),attemptByStudent=grouped(attempts,'studentId'),aliasByProgram=grouped(aliases,'ProgramID'),selectionByStudent=grouped(selections,'StudentID'),optionByStudent=grouped(options,'StudentID'),invalidByStudent=grouped(invalidGroups,'StudentID'),weightByProgram=grouped(weights,'ProgramID');
 const programById=new Map(programs.map(r=>[r.ProgramID,r])),policyByProgram=new Map(policies.map(r=>[r.ProgramID,r])),placementByStudent=new Map(placements.map(r=>[r.StudentID,r])),officialByStudent=new Map(official.map(r=>[r.StudentID,r])),catalogById=new Map(catalog.map(r=>[r.CourseID,r]));
 const rows=students.map(s=>{
 const pid=s.ProgramID,sid=s.StudentID,program=programById.get(pid),studentCourses=(pcByProgram.get(pid)??[]),results=(attemptByStudent.get(sid)??[]),studentAliases=(aliasByProgram.get(pid)??[]),studentSelections=(selectionByStudent.get(sid)??[]),placement=placementByStudent.get(sid)??null;
 const groups=(invalidByStudent.get(sid)??[]).map(r=>`COMBO_CHOICE_GROUP_INVALID:${r.ChoiceGroupID}`);
 const output=calculateProgress(program,studentCourses,results,studentAliases,groups.length?[]:(optionByStudent.get(sid)??[]).filter(r=>r.ProgramID===pid).map(r=>({ProgramCourseID:r.ProgramCourseID,CourseID:r.CourseID,Credits:r.Credits})),policyByProgram.get(pid),groups,(weightByProgram.get(pid)??[]));
 const {computedAt,...progress}=output as Row;
 const input={student:{StudentID:sid,ProgramID:pid,Status:s.Status,AccountStatus:s.AccountStatus},semester:term,rule:rules.find(r=>r.ProgramID===pid)??null,progress:{studentId:sid,...progress},attempts:results,aliases:studentAliases.map(r=>({SourceCourseID:r.SourceCourseID,TargetCourseID:r.TargetCourseID})),placement,selections:studentSelections};
 const evaluation=evaluateEligibility(input),sourceHash=fingerprint(input),confirmation=officialByStudent.get(sid),isStale=confirmation?confirmation.SourceHash!==sourceHash:false;
 const category=evaluation.status==='REVIEW_REQUIRED'?'INSUFFICIENT_DATA':!confirmation||isStale?'AWAITING_CONFIRMATION':evaluation.status;
 const dueIssues:string[]=period?[]:['ACADEMIC_PERIOD_NOT_CONFIGURED'],due:Row[]=[],alternatives:Row[]=[];
 let relativeSemester:number|null=null;if(period){const base=period.Kind==='BLOCK3'?periods.find(p=>p.AcademicPeriodID===period.ParentPeriodID):period,entry=periods.find(p=>p.AcademicPeriodID===placement?.EntryAcademicPeriodID);if(!entry||!base||!base.StartDate||!entry.StartDate||new Date(base.StartDate)<new Date(entry.StartDate))dueIssues.push('ACTUAL_PATHWAY_NOT_CONFIGURED');else relativeSemester=periods.filter(p=>p.Kind==='SEMESTER'&&p.StartDate&&new Date(p.StartDate)>new Date(entry.StartDate)&&new Date(p.StartDate)<=new Date(base.StartDate)).length;}
 const mapping=new Map<number,number>(studentAliases.map(a=>[a.SourceCourseID,a.TargetCourseID]));const canonical=(id:number)=>{const seen=new Set<number>();while(mapping.has(id)){if(seen.has(id))return -1;seen.add(id);id=mapping.get(id)!;}return id;};
 if(relativeSemester!==null&&progress.credits.completeConfiguration)for(const requirement of progress.requirements){if(!requirement.required||requirement.completed)continue;const same=studentCourses.filter(c=>c.ProgramCourseID===requirement.id||(requirement.kind==='COURSE'&&c.EntryKind==='COURSE'&&canonical(c.CourseID)===requirement.courseId));const semesters=same.map(c=>c.RecommendedSemester);if(semesters.some(n=>n===null)){dueIssues.push(`RECOMMENDED_SEMESTER_MISSING:${requirement.id}`);continue;}if(Math.min(...semesters)>relativeSemester)continue;
 const choices=requirement.choices as number[];if(choices.length!==1){alternatives.push({requirementId:requirement.id,name:requirement.name,courseIds:choices});continue;}const key=choices[0],course=catalogById.get(key),matching=results.filter(r=>canonical(r.courseId)===key);if(matching.some(r=>['PASSED','RECOGNIZED'].includes(r.status))){dueIssues.push(`ACHIEVEMENT_ALREADY_USED:${requirement.id}`);continue;}matching.sort((a,b)=>new Date(b.periodStartDate??0).getTime()-new Date(a.periodStartDate??0).getTime()||b.attemptNumber-a.attemptNumber||b.id-a.id);const inProgress=matching[0]?.status==='IN_PROGRESS',failed=matching.some(r=>r.status==='FAILED');const comboExcluded=(weightByProgram.get(pid)??[]).some(w=>/^PHE_COM/i.test(String(w.ComboCode??''))&&canonical(Number(w.CourseID))===key);const ojtCreditExcluded=comboExcluded||isExcludedFromOjtCredits(`${course?.CourseName??''} ${course?.CourseCode??''} ${requirement.name??''} ${requirement.courseCode??''}`);due.push({requirementId:requirement.id,courseId:key,courseCode:course?.CourseCode??requirement.courseCode,courseName:course?.CourseName??requirement.name,credits:requirement.credits,recommendedSemester:Math.min(...semesters),reason:inProgress?'IN_PROGRESS':failed?'RETAKE':'NOT_COMPLETED',needsEnrollment:!inProgress,excludedFromOjtCredits:ojtCreditExcluded});}
 const alertTypes=academicAlertTypes(evaluation,!!progress.credits.completeConfiguration,due,alternatives);
 return {studentId:sid,studentCode:s.StudentCode,fullName:s.FullName,email:s.Email,userId:s.UserID,programId:pid,cohortId:s.CohortID,groupCode:s.GroupCode,majorId:s.MajorID,comboIds:studentSelections.filter(r=>r.ProgramID===pid&&r.ConfirmedAt).map(r=>r.ProgramComboID),category,evaluation,officialCheckId:confirmation?.CheckID??null,officialStale:isStale,sourceHash,alertHash:fingerprint({sourceHash,relativeSemester,missingRequiredCourses:due,alternativeRequirements:alternatives,alertTypes,dueIssues,period}),relativeSemester,missingRequiredCourses:due,alternativeRequirements:alternatives,dataIssues:[...new Set([...dueIssues,...(progress.credits.completeConfiguration?[]:progress.issues)])],alertTypes};
 });
 return {scope,semester:term,period,rows,cohorts:names,majors,combos,computedAt:new Date().toISOString()};
}
