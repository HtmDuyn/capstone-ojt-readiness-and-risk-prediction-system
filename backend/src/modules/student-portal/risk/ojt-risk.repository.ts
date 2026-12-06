import { currentProgramSemesterSql,transcriptSemesterSql } from '../../students/profiles/student-semester.sql';
import type { PoolClient } from 'pg';
import { latestOjt202PassedSql } from '../../eligibility/official-results/frontend-results.repository';

export const riskPlacement = async (c:PoolClient,studentId:number) => (await c.query(`SELECT ${transcriptSemesterSql()} AS actual,
 ${currentProgramSemesterSql('p')} AS stage,
 s."ProgramID" AS program,${latestOjt202PassedSql('s')} AS "hasPassedOjt202",
 (SELECT jsonb_agg(jsonb_build_object('id',a."AcademicPeriodID",'semester',${currentProgramSemesterSql('p')}+
 (SELECT count(*)::int FROM "AcademicPeriods" elapsed WHERE elapsed."Kind"='SEMESTER' AND elapsed."StartDate">anchor."StartDate" AND elapsed."StartDate"<=a."StartDate"),
 'startDate',a."StartDate",'endDate',a."EndDate") ORDER BY a."StartDate")
 FROM "AcademicPeriods" a WHERE a."Kind"='SEMESTER' AND a."StartDate">=anchor."StartDate") AS periods
 FROM "Students" s LEFT JOIN "StudentAcademicPlacements" p USING("StudentID")
 LEFT JOIN "AcademicPeriods" assigned ON assigned."AcademicPeriodID"=p."CurrentAcademicPeriodID"
 LEFT JOIN "AcademicPeriods" anchor ON anchor."AcademicPeriodID"=CASE WHEN assigned."Kind"='BLOCK3' THEN assigned."ParentPeriodID" ELSE assigned."AcademicPeriodID" END
 WHERE s."StudentID"=$1`,[studentId])).rows[0];

export const riskWindow = async (c:PoolClient,id:number) => (await c.query(`SELECT w."ClosesAt" AS deadline,w."Status" AS status,
 term."StartDate" AS "ojtStartDate" FROM "OJTSemesters" term
 LEFT JOIN "OJTAssessmentWindows" w USING("OJTSemesterID") WHERE term."OJTSemesterID"=$1`,[id])).rows[0];

export const targetSemesterForPeriod = async (c:PoolClient,periodId:number) =>
 (await c.query('SELECT "OJTSemesterID" FROM "OJTSemesters" WHERE "AcademicPeriodID"=$1',[periodId])).rows[0]?.OJTSemesterID??null;

export const programEligibilityCredits = async (c:PoolClient,id:number,target:number|null) => (await c.query(`SELECT credit."Credits",
 (SELECT rule."MaxUnpassedCourses" FROM "OJTActiveRuleSets" active JOIN "OJTRuleSets" rule USING("RuleSetID")
  WHERE active."ProgramID"=credit."ProgramID" AND active."ScopeSemesterID" IN (0,COALESCE($2::int,0)) AND rule."Status"='PUBLISHED'
  ORDER BY active."ScopeSemesterID" DESC LIMIT 1) AS "MaxUnpassedCourses"
 FROM "ProgramEligibilityCredits" credit WHERE credit."ProgramID"=$1`,[id,target])).rows[0];
