import type { PoolClient } from 'pg';
import { OJT_ROADMAP_TARGET_SEMESTER } from '../planning/course-plan.policy';
import type { Row } from '../student-context.service';
import { inferActiveStudySemester, inferStudySemester, validSemester } from '../academic/study-semester.policy';
import type { AcademicProgressData } from '../../students/progress/academic-progress';
import * as riskRepo from './ojt-risk.repository';

export type RiskPeriod={id:number;semester:number;startDate:string;endDate:string};

export type RiskContext={referenceDate:string;ojtSemesterId:number|null;rule:Row|null;curriculumSemester:number|null;
  actualSemester:number|null;expectedActualSemester:number|null;delayedSemesters:number|null;
  progressStatus:'ON_TRACK'|'DELAYED'|'AHEAD'|'UNKNOWN';deadline:string|null;
  remainingByCurriculum:number|null;remainingByDeadline:number|null;periods:RiskPeriod[];issues:string[]};

export async function loadRiskContext(c:PoolClient,studentId:number,target:number|null,now:Date,attempts:AcademicProgressData['attempts']):Promise<RiskContext>{
  const row=await riskRepo.riskPlacement(c,studentId);
  const issues:string[]=[];
  const stage=inferActiveStudySemester(attempts)
    ?? (validSemester(row?.activeCourseStage)?row.activeCourseStage:null)
    ?? inferStudySemester(attempts)
    ?? (validSemester(row?.storedStage)?row.storedStage:null);
  const actual=Number.isInteger(row?.actual)&&row.actual>=0?row.actual:null;
  const expected=row?.entry_date&&row?.current_date&&Number.isInteger(row.expected)?row.expected:null;
  if(stage===null)issues.push('CURRICULUM_SEMESTER_UNAVAILABLE');
  if(actual===null||expected===null)issues.push('ACTUAL_SEMESTER_UNAVAILABLE');
  else if(actual!==expected)issues.push('ACTUAL_SEMESTER_STALE');
  const delay=stage!==null&&actual!==null&&actual===expected?actual-stage:null;
  const periods:RiskPeriod[]=row?.periods??[];
  const window=target===null?null:await riskRepo.riskWindow(c,target);
  const rawDeadline=window?.deadline?new Date(window.deadline):null;
  const deadline=['OPEN','CLOSED'].includes(window?.status)&&rawDeadline&&Number.isFinite(rawDeadline.getTime())?rawDeadline.toISOString():null;
  if(target===null)issues.push('OJT_TARGET_UNAVAILABLE');
  else if(!deadline)issues.push('ASSESSMENT_DEADLINE_UNAVAILABLE');
  const condition=await riskRepo.programEligibilityCredits(c,row?.program);
  const rule=condition?{
    RuleSetID:null,ProgramID:row?.program,OJTSemesterID:null,
    Version:0,Name:'Ngưỡng OJT theo khung chương trình',
    MinCredits:Number(condition.Credits),MaxUnpassedCourses:null,DebtBasis:'FAILED_ATTEMPTS',Status:'PUBLISHED',
  }:null;
  const eligiblePeriods=periods.filter(p=>p.semester<=OJT_ROADMAP_TARGET_SEMESTER
    && Date.parse(p.endDate+'T23:59:59+07:00')>=now.getTime()
    && (!deadline||Date.parse(p.startDate+'T00:00:00+07:00')<Date.parse(deadline))
    && (!window?.ojtStartDate||Date.parse(p.startDate)<new Date(window.ojtStartDate).getTime()));
  if(!periods.length)issues.push('CALENDAR_PATHWAY_UNAVAILABLE');
  if(stage!==null&&stage<=OJT_ROADMAP_TARGET_SEMESTER){
    for(let semester=stage;semester<=OJT_ROADMAP_TARGET_SEMESTER;semester++){
      if(periods.filter(p=>p.semester===semester).length!==1)issues.push('CALENDAR_PATHWAY_INCOMPLETE');
    }
  }
  return {referenceDate:now.toISOString(),ojtSemesterId:target,rule,curriculumSemester:stage,actualSemester:actual,expectedActualSemester:expected,
    delayedSemesters:delay===null?null:Math.max(0,delay),progressStatus:delay===null?'UNKNOWN':delay>0?'DELAYED':delay<0?'AHEAD':'ON_TRACK',
    deadline,remainingByCurriculum:stage===null?null:Math.max(0,OJT_ROADMAP_TARGET_SEMESTER-stage),
    remainingByDeadline:deadline?eligiblePeriods.filter(p=>Date.parse(p.startDate+'T00:00:00+07:00')>now.getTime()
      && Date.parse(p.endDate+'T00:00:00+07:00')<=Date.parse(deadline)).length:null,
    periods:eligiblePeriods,issues};
}
