import type { PoolClient } from 'pg';
import { latestOjt202PassedSql } from '../../eligibility/official-results/frontend-results.repository';

export const riskPlacement = async (c:PoolClient,studentId:number,referenceDate:Date) => (await c.query(`SELECT p."ActualSemester" AS actual,
 "StudentCurriculumSemester"(s."StudentID",p."CurrentAcademicPeriodID") AS stage,
 CASE WHEN entry."StartDate"<=($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date THEN
   (SELECT count(DISTINCT t."StartDate")::int FROM "AcademicPeriods" t WHERE t."Kind"='SEMESTER'
   AND t."StartDate">entry."StartDate" AND t."StartDate"<=($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
 END AS expected,
 ${latestOjt202PassedSql()} AS "hasPassedOjt202",
 s."ProgramID" AS program,
 (SELECT jsonb_agg(jsonb_build_object('id',a."AcademicPeriodID",'semester',m."CurriculumSemester",
 'startDate',a."StartDate",'endDate',a."EndDate") ORDER BY a."StartDate")
 FROM "CohortCurriculumPeriods" m JOIN "AcademicPeriods" a USING("AcademicPeriodID")
 WHERE m."CohortID"=p."CohortID" AND m."GroupCode"=p."GroupCode" AND a."Kind"='SEMESTER') AS periods
 FROM "Students" s LEFT JOIN "StudentAcademicPlacements" p USING("StudentID")
 LEFT JOIN "AcademicPeriods" entry ON entry."AcademicPeriodID"=p."EntryAcademicPeriodID"
 WHERE s."StudentID"=$1`,[studentId,referenceDate])).rows[0];

export const riskWindow = async (c:PoolClient,id:number) => (await c.query(`SELECT w."ClosesAt" AS deadline,w."Status" AS status,
 term."StartDate" AS "ojtStartDate" FROM "OJTSemesters" term
 LEFT JOIN "OJTAssessmentWindows" w USING("OJTSemesterID") WHERE term."OJTSemesterID"=$1`,[id])).rows[0];

export const programEligibilityCredits = async (c:PoolClient,id:number) => (await c.query('SELECT "Credits" FROM "ProgramEligibilityCredits" WHERE "ProgramID"=$1',[id])).rows[0];
