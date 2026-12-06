import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import { type Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { positiveId } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { detail as curriculumDetail } from '../../curriculum/catalog/catalog.service';
import { eligibility,evaluateEligibility } from '../../eligibility/checks/eligibility.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import { loadAcademicProgress,progressFromData,type AcademicProgressData } from '../../students/progress/academic-progress';
import { assessAcademicWarning } from '../risk/academic-warning.policy';
import { earlyWarning } from '../risk/early-warning.policy';
import { projectOjtHorizon } from '../risk/ojt-horizon.policy';
import { loadRiskContext,type RiskContext } from '../risk/ojt-risk-context.service';
import { ownStudent,publicEligibility,type Row } from '../student-context.service';
import * as academicRepo from './academic.repository';
import type { AssessmentReadContext } from './assessment-read-context';

export async function summaryWithClient(c:PoolClient,studentId:number,semesterId:number|null,loaded?:AcademicProgressData,eligibilityData?:Row,assessmentReads?:AssessmentReadContext,_warningRule?:Row) {
  const source=loaded??await loadAcademicProgress(c,studentId);
  const progress=progressFromData(source,false,false);
  const decision=eligibilityData??await eligibility(studentId,{ojtSemesterId:semesterId},c,progress,source);
  // Before curriculum semester 6, use the student's curriculum credit threshold.
  const referenceDate=assessmentReads?.studyPeriod?.referenceDate??new Date();
  const riskContext:RiskContext=assessmentReads?.historical?{
    referenceDate:referenceDate.toISOString(),ojtSemesterId:semesterId,rule:_warningRule??null,
    curriculumSemester:assessmentReads.studyPeriod?.curriculumSemester??null,actualSemester:null,expectedActualSemester:null,
    hasPassedOjt202:false,
    delayedSemesters:null,progressStatus:'UNKNOWN',deadline:null,remainingByCurriculum:null,remainingByDeadline:null,
    periods:[],issues:['HISTORICAL_VIEW_NOT_ASSESSED'],
  }:await loadRiskContext(c,studentId,semesterId,referenceDate);
  if(assessmentReads)assessmentReads.riskContext=riskContext;
  const current=riskContext.curriculumSemester!==null&&riskContext.curriculumSemester>=6
    ? {...decision.current,status:'NOT_APPLICABLE',rule:null,missingCredits:null}
    :riskContext.rule?evaluateEligibility({student:{StudentID:studentId,Status:'ACTIVE',AccountStatus:'ACTIVE'},
    semester:{OJTSemesterID:semesterId},rule:riskContext.rule,progress,attempts:source.attempts,aliases:source.aliases}):decision.current;
  const official=decision.official;
  const warningIssues=progress.issues.filter(issue=>!issue.startsWith('GPA_'));
  const warning=earlyWarning({currentSemester:riskContext.curriculumSemester,earnedCredits:current.earnedCredits,
    completeConfiguration:!!progress.credits.completeConfiguration,issues:warningIssues,
    eligibilityStatus:current.status,missingCredits:current.missingCredits,failedCourseCount:current.unpassedCourseCount,
    maxUnpassedCourses:current.rule?.maxUnpassedCourses??null});
  const results=source.attempts;
  const outstanding=progress.requirements.filter((r:Row)=>!r.completed).map((r:Row)=>({...r,learningStatus:current.unpassedCourses.some((u:Row)=>r.choices.includes(u.courseId))?'FAILED':results.some(a=>r.choices.includes(a.courseId)&&a.status==='IN_PROGRESS')?'IN_PROGRESS':'NOT_STUDIED'}));
  const deadline=semesterId ? await academicRepo.assessmentDeadline(c,semesterId) : null;
  const stage=riskContext.curriculumSemester;
  const due=progress.requirements.filter(r=>stage!==null&&r.required&&!r.completed&&source.courses.some(p=>p.ProgramCourseID===r.id&&p.RecommendedSemester!==null&&p.RecommendedSemester<stage));
  const baselineComplete=stage!==null&&source.courses.filter(p=>p.IsRequired).every(p=>p.RecommendedSemester!==null&&Number.isInteger(p.RecommendedSemester));
  const groups=await academicRepo.prerequisiteGroups(c,source.program?.ProgramID);
  if(assessmentReads)assessmentReads.prerequisiteGroups=groups;
  const aliasMap=new Map<number,number>(source.aliases.map(a=>[a.SourceCourseID,a.TargetCourseID]));
  const canonical=(id:number)=>{const seen=new Set<number>();while(aliasMap.has(id)){if(seen.has(id))return -1;seen.add(id);id=aliasMap.get(id)!;}return id;};
  const achieved=new Set(source.attempts.filter(a=>['PASSED','RECOGNIZED'].includes(a.status)).map(a=>canonical(a.courseId)));
  const debtIds=new Set<number>(current.unpassedCourses.map((r:Row)=>r.courseId));
  const blockingIds=new Set<number>(groups.filter(g=>due.some(r=>r.id===g.requirementId)&&g.courseIds.filter((id:number)=>achieved.has(canonical(id))).length<g.minimumPassed)
    .flatMap(g=>g.courseIds.map(canonical).filter((id:number)=>debtIds.has(id))));
  const horizon=projectOjtHorizon(source,riskContext,groups);
  const potential=progress.credits.completeConfiguration?Math.max(0,horizon.enrolled.earnedCredits-current.earnedCredits):null;
  if(assessmentReads)assessmentReads.horizon=horizon;
  const hasStudiedOjt202=results.some(result=>result.courseCode?.trim().toUpperCase()==='OJT202'
    && ['IN_PROGRESS','PASSED','FAILED','RECOGNIZED'].includes(result.status));
  const assessment=assessAcademicWarning({context:riskContext,horizon,available:warning.available,gateReasons:warning.reasons,semester:stage,status:current.status,
    hasStudiedOjt202,
    earnedCredits:current.earnedCredits,missingCredits:current.missingCredits,debt:current.unpassedCourseCount,
    maxDebt:current.rule?.maxUnpassedCourses??null,
    overdueCredits:baselineComplete?due.reduce((sum,r)=>sum+(r.credits??0),0):null,overdueCourses:due.map(r=>r.courseCode??r.name),
    blockingCourses:[...blockingIds].map(id=>current.unpassedCourses.find((r:Row)=>r.courseId===id)?.courseCode??String(id)),
    projectedStatus:horizon.enrolled.status,projectedCredits:horizon.enrolled.earnedCredits,projectedDebt:horizon.enrolled.failedCourseCount,
    deadline:deadline?.assessmentDeadline?new Date(deadline.assessmentDeadline).toISOString():null,
    now:assessmentReads?.studyPeriod?.referenceDate});
  const result={studentId,programId:progress.program?.id,ojtSemesterId:semesterId,earnedCredits:current.earnedCredits,missingCredits:current.missingCredits,failedCourseCount:current.unpassedCourseCount,failedCourses:current.unpassedCourses,outstandingCourses:outstanding,inProgressCredits:potential,currentEligibility:publicEligibility(current),officialEligibility:publicEligibility(official),academicProgress:progress,scenario:{assumption:'ALL_CURRENT_COURSES_PASSED',potentialCredits:potential===null?null:current.earnedCredits+potential,isAiPrediction:false},gpa:progress.gpa,gpaScale:progress.gpaScale,issues:progress.issues,deadline,computedAt:progress.computedAt};
  const data=assessmentReads?result:(await enrichListRows(c,[result]))[0];
  return {...data,currentSemester:warning.currentSemester,academicWarning:assessment,earlyWarning:{...warning,riskLevel:assessment.level,assessment},
    failedCourses:assessmentReads?current.unpassedCourses:await enrichListRows(c,current.unpassedCourses),
    outstandingCourses:assessmentReads?outstanding:await enrichListRows(c,outstanding)};
}

export async function supplementaryWithClient(c:PoolClient,studentId:number,programId:number,data:Row) {
    const prerequisites=await academicRepo.coursePrerequisites(c,programId);
    const displayPrerequisites=await enrichListRows(c,prerequisites);
    return {studentId,missingCredits:data.missingCredits,items:await enrichListRows(c,data.outstandingCourses.filter((r:Row)=>r.learningStatus!=='IN_PROGRESS').map((r:Row)=>({requirementId:r.id,courseId:r.courseId,courseCode:r.courseCode,name:r.name,choices:r.choices,credits:r.credits,reason:r.learningStatus==='FAILED'?'RETAKE':'UNCOMPLETED_REQUIREMENT',prerequisites:displayPrerequisites.filter(p=>r.choices.includes(p.courseId)),availability:'NOT_MANAGED',isAiRecommendation:false}))),issues:data.issues};
}

export async function curriculumWithClient(c:PoolClient,studentId:number,programId:number) {
  const data=await curriculumDetail(c,programId);
  if(data.status!=='PUBLISHED')throw invalid('Curriculum is not published.',409,'CURRICULUM_NOT_PUBLISHED');
  return (await enrichListRows(c,[{...data,studentId}]))[0];
}

export async function notifications(params:Row,actor:Actor,existingClient?:PoolClient) {
  if(params.unread!==undefined&&!['true','false'].includes(params.unread))throw invalid('unread must be true or false.');
  const {page, limit, offset} = pagination(params, ['unread']);
  if (offset > 2147483647) throw invalid('Pagination exceeds allowed range.');
  return readTransaction(async c => {
    await ownStudent(c, actor);
    const unread = params.unread === undefined ? null : params.unread === 'true';
    const result = await academicRepo.notificationPage(c,actor.userId,unread,limit,offset);
    return {...result, items: await enrichListRows(c, result.items), page, limit};
  }, existingClient);
}

export async function readNotification(id:number,actor:Actor,isRead:boolean) {return academicTransaction(async c=>{await ownStudent(c,actor);const r=await academicRepo.setNotificationRead(c,id,actor.userId,isRead);if(!r)throw invalid('Notification not found.',404);return {...r,unreadCount:await academicRepo.unreadNotifications(c,actor.userId)};});}

export async function currentAssignment(params:Row,actor:Actor,existingClient?:PoolClient) {
  pagination(params,['ojtSemesterId','assignmentId']);
  return readTransaction(async c=>{
    const s=await ownStudent(c,actor);
    const row=await academicRepo.currentAssignment(c,s.StudentID,params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId'),params.assignmentId===undefined?null:positiveId(params.assignmentId,'assignmentId'));
    return row?(await enrichListRows(c,[row]))[0]:null;
  },existingClient);
}
