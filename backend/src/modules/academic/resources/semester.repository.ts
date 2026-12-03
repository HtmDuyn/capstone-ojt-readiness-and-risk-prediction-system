import type { PoolClient } from 'pg';

export const semesterCount = async (c:PoolClient,id:number|null) => (await c.query('SELECT count(*)::int n FROM "OJTSemesters" WHERE ($1::int IS NULL OR "OJTSemesterID"=$1)',[id])).rows[0].n;

export const semesterPage = async (c:PoolClient,id:number|null,limit:number,offset:number) => (await c.query(`SELECT o."OJTSemesterID" AS id,o."OJTSemesterID" AS "ojtSemesterId",o."SemesterCode" AS code,o."Name" AS name,
 o."AcademicYearID" AS "academicYearId",o."AcademicPeriodID" AS "academicPeriodId",o."StartDate" AS "startDate",o."EndDate" AS "endDate",o."Status" AS status,
 (SELECT to_jsonb(w) FROM "OJTAssessmentWindows" w WHERE w."OJTSemesterID"=o."OJTSemesterID") AS "assessmentWindow",
 (SELECT count(*)::int FROM "OJTRegistrations" r WHERE r."OJTSemesterID"=o."OJTSemesterID") AS "registrationCount",
 (SELECT count(*)::int FROM ojt_history."StudentEligibilityItems" h WHERE h."OJTSemesterID"=o."OJTSemesterID") AS "handedOffStudentCount"
 FROM "OJTSemesters" o WHERE ($1::int IS NULL OR o."OJTSemesterID"=$1) ORDER BY o."OJTSemesterID" DESC LIMIT $2 OFFSET $3`,[id,limit,offset])).rows;
