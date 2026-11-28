import type { PoolClient } from 'pg';
import { activeRule } from '../eligibility/eligibility.service';
import { OJT_ROADMAP_TARGET_SEMESTER } from './course-plan';
import type { Row } from './shared';

export type RiskPeriod={id:number;semester:number;startDate:string;endDate:string};
export type RiskContext={referenceDate:string;ojtSemesterId:number|null;rule:Row|null;curriculumSemester:number|null;
  actualSemester:number|null;expectedActualSemester:number|null;delayedSemesters:number|null;
  progressStatus:'ON_TRACK'|'DELAYED'|'AHEAD'|'UNKNOWN';deadline:string|null;
  remainingByCurriculum:number|null;remainingByDeadline:number|null;periods:RiskPeriod[];issues:string[]};

export async function loadRiskContext(c:PoolClient,studentId:number,target:number|null,now:Date):Promise<RiskContext>{
  const row=(await c.query(`SELECT p."ActualSemester" AS actual,
    "StudentCurriculumSemester"(s."StudentID",p."CurrentAcademicPeriodID") AS stage,
    (SELECT count(*)::int FROM "AcademicPeriods" t WHERE t."Kind"='SEMESTER'
      AND t."StartDate">entry."StartDate" AND t."StartDate"<=COALESCE(parent."StartDate",current."StartDate")) AS expected,
    s."ProgramID" AS program,
    (SELECT jsonb_agg(jsonb_build_object('id',a."AcademicPeriodID",'semester',m."CurriculumSemester",
      'startDate',a."StartDate",'endDate',a."EndDate") ORDER BY a."StartDate")
     FROM "CohortCurriculumPeriods" m JOIN "AcademicPeriods" a USING("AcademicPeriodID")
     WHERE m."CohortID"=p."CohortID" AND m."GroupCode"=p."GroupCode" AND a."Kind"='SEMESTER') AS periods,
    entry."StartDate" AS entry_date,current."StartDate" AS current_date
    FROM "Students" s LEFT JOIN "StudentAcademicPlacements" p USING("StudentID")
    LEFT JOIN "AcademicPeriods" entry ON entry."AcademicPeriodID"=p."EntryAcademicPeriodID"
    LEFT JOIN "AcademicPeriods" current ON current."AcademicPeriodID"=p."CurrentAcademicPeriodID"
    LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=current."ParentPeriodID"
    WHERE s."StudentID"=$1`,[studentId])).rows[0];
  const issues:string[]=[];
  const stage=Number.isInteger(row?.stage)?row.stage:null;
  const actual=Number.isInteger(row?.actual)&&row.actual>=0?row.actual:null;
  const expected=row?.entry_date&&row?.current_date&&Number.isInteger(row.expected)?row.expected:null;
  if(stage===null)issues.push('CURRICULUM_SEMESTER_UNAVAILABLE');
  if(actual===null||expected===null)issues.push('ACTUAL_SEMESTER_UNAVAILABLE');
  else if(actual!==expected)issues.push('ACTUAL_SEMESTER_STALE');
  const delay=stage!==null&&actual!==null&&actual===expected?actual-stage:null;
  const periods:RiskPeriod[]=row?.periods??[];
  const window=target===null?null:(await c.query(`SELECT w."ClosesAt" AS deadline,w."Status" AS status,
    term."StartDate" AS "ojtStartDate" FROM "OJTSemesters" term
    LEFT JOIN "OJTAssessmentWindows" w USING("OJTSemesterID") WHERE term."OJTSemesterID"=$1`,[target])).rows[0];
  const rawDeadline=window?.deadline?new Date(window.deadline):null;
  const deadline=window?.status!=='DRAFT'&&rawDeadline&&Number.isFinite(rawDeadline.getTime())?rawDeadline.toISOString():null;
  if(target===null)issues.push('OJT_TARGET_UNAVAILABLE');
  if(!deadline||!Number.isFinite(Date.parse(deadline)))issues.push('ASSESSMENT_DEADLINE_UNAVAILABLE');
  const rule=target===null?null:await activeRule(c,row?.program,target);
  if(!rule||rule.Status!=='PUBLISHED'||rule.ProgramID!==row?.program
    ||(rule.OJTSemesterID!==null&&rule.OJTSemesterID!==target)
    ||rule.MinCredits===null||!Number.isFinite(Number(rule.MinCredits))||Number(rule.MinCredits)<0
    ||(rule.MaxUnpassedCourses!==null&&(!Number.isInteger(rule.MaxUnpassedCourses)||rule.MaxUnpassedCourses<0)))issues.push('OJT_RULE_INVALID');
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
