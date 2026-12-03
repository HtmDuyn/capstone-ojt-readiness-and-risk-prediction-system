import type { PoolClient } from 'pg';

export const assessmentWindowCount = async (c:PoolClient,id:number|null) => (await c.query('SELECT count(*)::int n FROM "OJTAssessmentWindows" WHERE ($1::int IS NULL OR "OJTSemesterID"=$1)',[id])).rows[0].n;
export const assessmentWindowPage = async (c:PoolClient,id:number|null,limit:number,offset:number) => (await c.query('SELECT * FROM "OJTAssessmentWindows" WHERE ($1::int IS NULL OR "OJTSemesterID"=$1) ORDER BY "OJTSemesterID" DESC LIMIT $2 OFFSET $3',[id,limit,offset])).rows;
export const assessmentWindowExists = async (c:PoolClient,id:number) => (await c.query('SELECT 1 FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1',[id])).rowCount;
export const assessmentWindow = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1',[id])).rows[0];
export const semesterCount = async (c:PoolClient,id:number|null) => (await c.query('SELECT count(*)::int n FROM "OJTSemesters" WHERE ($1::int IS NULL OR "OJTSemesterID"=$1)',[id])).rows[0].n;
export const semesterPage = async (c:PoolClient,id:number|null,limit:number,offset:number) => (await c.query(`SELECT o."OJTSemesterID" AS id,o."OJTSemesterID" AS "ojtSemesterId",o."SemesterCode" AS code,o."Name" AS name,
 o."AcademicYearID" AS "academicYearId",o."AcademicPeriodID" AS "academicPeriodId",o."StartDate" AS "startDate",o."EndDate" AS "endDate",o."Status" AS status,
 (SELECT to_jsonb(w) FROM "OJTAssessmentWindows" w WHERE w."OJTSemesterID"=o."OJTSemesterID") AS "assessmentWindow",
 (SELECT count(*)::int FROM "OJTRegistrations" r WHERE r."OJTSemesterID"=o."OJTSemesterID") AS "registrationCount",
 (SELECT count(*)::int FROM ojt_history."StudentEligibilityItems" h WHERE h."OJTSemesterID"=o."OJTSemesterID") AS "handedOffStudentCount"
 FROM "OJTSemesters" o WHERE ($1::int IS NULL OR o."OJTSemesterID"=$1) ORDER BY o."OJTSemesterID" DESC LIMIT $2 OFFSET $3`,[id,limit,offset])).rows;
export const alertBatch = async (c:PoolClient,id:number) => (await c.query(`SELECT "BatchID" AS "batchId","OJTSemesterID" AS "ojtSemesterId","Request" AS request,"Channel" AS channel,"Summary" AS summary,"CreatedBy" AS "createdBy","CreatedAt" AS "createdAt"
 FROM "AcademicAlertNotificationBatches" WHERE "BatchID"=$1`,[id])).rows[0];
export const alertDeliveryCount = async (c:PoolClient,id:number) => (await c.query('SELECT count(*)::int n FROM "AcademicAlertNotificationDeliveries" WHERE "BatchID"=$1',[id])).rows[0].n;
export const alertDeliveries = async (c:PoolClient,id:number,limit:number,offset:number) => (await c.query(`SELECT d."StudentID" AS "studentId",d."NotificationID" AS "notificationId",d."EmailID"::text AS "emailId",d."Snapshot" AS snapshot,e."Status" AS "emailStatus"
 FROM "AcademicAlertNotificationDeliveries" d LEFT JOIN "EmailOutbox" e ON e."EmailID"=d."EmailID" WHERE d."BatchID"=$1 ORDER BY d."StudentID" LIMIT $2 OFFSET $3`,[id,limit,offset])).rows;
export const notificationBatches = async (c:PoolClient,limit:number,offset:number) => (await c.query(`WITH filtered AS(
 SELECT 'ALERT-'||"BatchID" AS id,'ALERT' AS type,"OJTSemesterID" AS "ojtSemesterId",NULL::int AS "academicPeriodId",'QUEUED'::text AS status,"Summary" AS summary,"CreatedBy" AS "createdBy","CreatedAt" AS "createdAt" FROM "AcademicAlertNotificationBatches"
 UNION ALL SELECT "Kind"||'-'||"RunID","Kind",("Request"->>'ojtSemesterId')::int,("Request"->>'academicPeriodId')::int,"Status",NULL::jsonb,"CreatedBy","CreatedAt" FROM "OJTAdvisoryRuns"),
 paged AS(SELECT * FROM filtered ORDER BY "createdAt" DESC,id DESC LIMIT $1 OFFSET $2)
 SELECT (SELECT count(*)::int FROM filtered) total,COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY "createdAt" DESC,id DESC),'[]'::jsonb) items FROM paged`,[limit,offset])).rows[0];
