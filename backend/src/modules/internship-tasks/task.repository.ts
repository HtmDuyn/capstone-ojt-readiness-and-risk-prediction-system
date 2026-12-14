import type { PoolClient } from 'pg';
import { enterpriseWorkPeriodStatusSql,visibleEnterpriseSemester } from '../enterprise/candidates/enterprise-periods';
import { academicPeriodStatusSql } from '../academic/calendar/period-status';

const hasTaskHistory = `(EXISTS (SELECT 1 FROM "TaskProgressUpdates" u WHERE u."TaskID"=t."TaskID")
  OR EXISTS (SELECT 1 FROM "OJTAlertEvaluations" e WHERE e."TaskID"=t."TaskID"))`;

const enterpriseTaskStatus = `CASE
        WHEN EXISTS (SELECT 1 FROM "TaskProgressUpdates" u WHERE u."TaskID"=t."TaskID" AND u."UpdatedByStudentID"=a."StudentID"
          AND u."PercentComplete"=100 AND COALESCE(u."UpdateDate"<=(to_jsonb(t)->>'DueAt')::timestamp,u."UpdateDate"<(t."DueDate"+1)::timestamp,true)) THEN 'DONE'
        WHEN COALESCE((to_jsonb(t)->>'DueAt')::timestamp,(t."DueDate"+1)::timestamp-interval '1 microsecond') < (now() AT TIME ZONE 'Asia/Ho_Chi_Minh') THEN 'OVERDUE' ELSE 'TODO' END`;

export const findTaskBatchReplay = (c:PoolClient, params:any[]) => c.query(`SELECT "UserID","Detail"::jsonb->'after' AS data FROM "AuditLogs" WHERE "EntityType"='InternshipTaskBatch' AND "Detail"::jsonb->'after'->>'key'=$1 LIMIT 1`, params);

export const lockTaskAssignments = (c:PoolClient, params:any[]) => c.query(`SELECT a."AssignmentID",a."EnterpriseID",a."Status",
      EXISTS(SELECT 1 FROM "InternshipEvaluations" ev WHERE ev."AssignmentID"=a."AssignmentID" AND ev."Status"='SUBMITTED') AS "EvaluationFinalized"
      FROM "InternshipAssignments" a WHERE a."AssignmentID"=ANY($1::int[]) FOR UPDATE OF a`, params);

export const taskAssignedAt = (c:PoolClient) => c.query(`SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD"T"HH24:MI:SS.US') AS instant`);

export const findInvalidTaskDeadline = (c:PoolClient, params:any[]) => c.query(`SELECT a."AssignmentID" AS "assignmentId"
      FROM "InternshipAssignments" a CROSS JOIN unnest($2::timestamp[]) AS due_dates("dueDate")
      WHERE a."AssignmentID"=ANY($1::int[])
        AND (due_dates."dueDate" <= $3::timestamp
          OR NOT COALESCE(due_dates."dueDate"::date <= a."EndDate",false))
      LIMIT 1`, params);

export const taskTimeSchemaReady = (c:PoolClient) => c.query(`SELECT count(*)=3 AS ready FROM pg_attribute
      WHERE attrelid='"InternshipTasks"'::regclass AND attname IN ('AssignedAt','DueAt','AssignedByName') AND NOT attisdropped`);

export const createInternshipTasks = (c:PoolClient, params:any[]) => c.query(`INSERT INTO "InternshipTasks" ("AssignmentID","TaskName","Description","AssignedDate","DueDate","Status","AssignedAt","DueAt","AssignedByName")
      SELECT selected."assignmentId",task."name",task."description",$5::timestamp::date,task."dueDate"::date,'TODO',$5::timestamp,task."dueDate",task."assignedByName"
      FROM unnest($1::int[]) AS selected("assignmentId")
      CROSS JOIN unnest($2::text[],$3::text[],$4::timestamp[],$6::text[]) AS task("name","description","dueDate","assignedByName")
      RETURNING "TaskID" AS id,"AssignmentID" AS "assignmentId",to_char("AssignedAt",'YYYY-MM-DD"T"HH24:MI:SS.US') AS "assignedAt","AssignedByName" AS "assignedByName"`, params);

export const notifyAssignedTasks = (c:PoolClient, params:any[]) => c.query(`INSERT INTO "Notifications" ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt")
      SELECT s."UserID",'Nhiệm vụ OJT mới',t."TaskName",'IN_APP','InternshipTask',t."TaskID",now()
      FROM "InternshipTasks" t JOIN "InternshipAssignments" a USING ("AssignmentID")
      JOIN "Students" s ON s."StudentID"=a."StudentID" WHERE t."TaskID"=ANY($1::int[])`, params);

export const lockUnusedTask = (c:PoolClient, params:any[]) => c.query(`SELECT t.* FROM "InternshipTasks" t JOIN "InternshipAssignments" a USING("AssignmentID")
      WHERE t."TaskID"=$1 AND a."EnterpriseID"=$2 FOR UPDATE OF t`, params);

export const hasTaskActivity = (c:PoolClient, params:any[]) => c.query(`SELECT 1 FROM "InternshipTasks" t WHERE t."TaskID"=$1 AND ${hasTaskHistory}`, params);

export const deleteInternshipTask = (c:PoolClient, params:any[]) => c.query('DELETE FROM "InternshipTasks" WHERE "TaskID"=$1', params);

export const findEnterpriseTaskDashboard = (c:PoolClient, params:any[]) => c.query(`WITH tasks AS (
      SELECT t."TaskID" AS id, t."TaskName" AS name, a."StudentID", t."DueDate" AS "dueDate",
        to_jsonb(t)->>'DueAt' AS "dueAt", upper(t."Status") AS status,
        ${enterpriseTaskStatus} AS "enterpriseStatus",
        t."DueDate" <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 7 AS upcoming
      FROM "InternshipTasks" t JOIN "InternshipAssignments" a USING ("AssignmentID")
      JOIN "StudentEnterpriseCoordination" co USING ("CoordinationID")
      WHERE a."EnterpriseID"=$1 AND ${visibleEnterpriseSemester('co."OJTSemesterID"')}
    ), attention AS (
      SELECT id,name,"dueAt","dueDate","enterpriseStatus",u."FullName" AS "fullName"
      FROM tasks JOIN "Students" s USING ("StudentID") JOIN "Users" u USING ("UserID")
      WHERE upcoming AND "enterpriseStatus"<>'DONE'
      ORDER BY coalesce("dueAt"::timestamp,"dueDate"::timestamp),id DESC LIMIT 3
    )
    SELECT count(*)::int AS total,
      count(*) FILTER (WHERE "enterpriseStatus"='DONE')::int AS completed,
      count(*) FILTER (WHERE status='IN_PROGRESS')::int AS "inProgress",
      count(*) FILTER (WHERE "enterpriseStatus"<>'DONE' AND status IS DISTINCT FROM 'IN_PROGRESS')::int AS todo,
      count(*) FILTER (WHERE "enterpriseStatus"='OVERDUE' AND "dueDate" IS NOT NULL)::int AS overdue,
      count(*) FILTER (WHERE upcoming AND "enterpriseStatus"='TODO')::int AS "dueSoon",
      (SELECT coalesce(jsonb_agg(to_jsonb(attention) ORDER BY coalesce("dueAt"::timestamp,"dueDate"::timestamp),id DESC),'[]') FROM attention) AS attention
    FROM tasks`, params);

export const studentOwnsTask = (c:PoolClient, params:any[]) => c.query('SELECT 1 FROM "Students" WHERE "StudentID"=$1 AND "UserID"=$2', params);

export const findInternshipTasks = (c:PoolClient, roleCode:string, id:number|null, params:any[]) => c.query(`WITH filtered AS (SELECT t."TaskID" AS id,t."AssignmentID" AS "assignmentId",t."TaskName" AS name,t."Description" AS description,t."AssignedDate" AS "assignedDate",t."DueDate" AS "dueDate",t."Status" AS status,
      to_jsonb(t)->>'AssignedAt' AS "assignedAt",to_jsonb(t)->>'DueAt' AS "dueAt",
      NULLIF(btrim(to_jsonb(t)->>'AssignedByName'),'') AS "assignedByName",
      ${roleCode==='ENTERPRISE' ? `${enterpriseTaskStatus} AS "enterpriseStatus",
        NOT ${hasTaskHistory} AS "canDelete",` : ''}
      a."StudentID" AS "studentId",a."EnterpriseID" AS "companyId",a."PositionID" AS "positionId",term."OJTSemesterID" AS "ojtSemesterId",
      (CASE WHEN a."OfficialOJTSemesterID" IS NOT NULL THEN ${academicPeriodStatusSql('term')}
        ELSE ${enterpriseWorkPeriodStatusSql('period','term')} END) AS "periodStatus",
      jsonb_build_object('id',a."AssignmentID",'status',a."Status",'startDate',a."StartDate",'endDate',a."EndDate") AS assignment
      FROM "InternshipTasks" t JOIN "InternshipAssignments" a ON a."AssignmentID"=t."AssignmentID" JOIN "Students" s ON s."StudentID"=a."StudentID"
      JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
      JOIN "OJTSemesters" term ON term."OJTSemesterID"=COALESCE(a."OfficialOJTSemesterID",co."OJTSemesterID")
      LEFT JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=term."AcademicPeriodID"
      WHERE ($1::int IS NULL OR a."AssignmentID"=$1) AND ($2::int IS NULL OR a."EnterpriseID"=$2) AND ($3::int IS NULL OR a."StudentID"=$3) AND ($4::int IS NULL OR a."PositionID"=$4) AND ($7::int IS NULL OR term."OJTSemesterID"=$7)
      ${roleCode==='ENTERPRISE' ? `AND ${visibleEnterpriseSemester('co."OJTSemesterID"')}` : ''}
      ${roleCode==='STUDENT' && !id ? `AND coalesce(upper(a."Status"),'') NOT IN ('CANCELLED','CANCELED')` : ''}
      ), paged AS (SELECT * FROM filtered ORDER BY id DESC LIMIT $5 OFFSET $6)
      SELECT (SELECT count(*)::int FROM filtered) AS total,COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY id DESC) FILTER (WHERE id IS NOT NULL),'[]'::jsonb) AS items FROM paged`, params);
