import type { PoolClient } from 'pg';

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
