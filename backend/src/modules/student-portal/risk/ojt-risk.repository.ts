import type { PoolClient } from 'pg';

export const riskPlacement = async (c:PoolClient,studentId:number) => (await c.query(`SELECT p."ActualSemester" AS actual,
 s."CurrentSemester" AS "storedStage",
 "StudentCourseSemesterTag"(s."StudentID") AS "activeCourseStage",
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

export const riskWindow = async (c:PoolClient,id:number) => (await c.query(`SELECT w."ClosesAt" AS deadline,w."Status" AS status,
 term."StartDate" AS "ojtStartDate" FROM "OJTSemesters" term
 LEFT JOIN "OJTAssessmentWindows" w USING("OJTSemesterID") WHERE term."OJTSemesterID"=$1`,[id])).rows[0];

export const programEligibilityCredits = async (c:PoolClient,id:number) => (await c.query('SELECT "Credits" FROM "ProgramEligibilityCredits" WHERE "ProgramID"=$1',[id])).rows[0];
