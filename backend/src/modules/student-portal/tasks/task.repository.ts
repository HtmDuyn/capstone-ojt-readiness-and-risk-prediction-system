import type { PoolClient } from 'pg';
import { transaction } from '../../../database/transaction';
import type { UploadedFile } from '../../../shared/upload.types';
import { taskAttachmentMetadata } from './task-attachment.repository';

const localDay = `(clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;

const canSubmitSql = `COALESCE(UPPER(t."Status") IN ('TODO','PENDING','IN_PROGRESS')
 AND UPPER(a."Status") IN ('ASSIGNED','ACTIVE','IN_PROGRESS')
 AND (a."StartDate" IS NULL OR a."StartDate"<=${localDay}
  OR (t."DueDate"<a."StartDate" AND (to_jsonb(t)->>'AssignedAt')::timestamp <= (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')))
 AND (a."EndDate" IS NULL OR a."EndDate">=${localDay}),false)`;

const submissionSelect = `SELECT u."UpdateID" AS id,u."TaskID" AS "taskId",u."UpdatedByStudentID" AS "studentId",
 COALESCE(u."ProgressDescription",'') AS content,
 u."PercentComplete" AS "percentComplete",${taskAttachmentMetadata('u')} AS attachment,
 u."UpdateDate" AT TIME ZONE 'Asia/Ho_Chi_Minh' AS "submittedAt",
 COALESCE(u."UpdateDate">(to_jsonb(submitted_task)->>'DueAt')::timestamp,u."UpdateDate">=(submitted_task."DueDate"+1)::timestamp,false) AS "isLate"
 FROM "TaskProgressUpdates" u JOIN "InternshipTasks" submitted_task ON submitted_task."TaskID"=u."TaskID"`;

export async function withTaskSubmissionTransaction<T>(work:(c:PoolClient)=>Promise<T>) {
 return transaction(work);
}

export const taskRecord = async (c:PoolClient,taskId:number,studentId:number,lock=false) => (await c.query(`SELECT t."TaskID" AS id,t."AssignmentID" AS "assignmentId",
 ${canSubmitSql} AS "canSubmit" FROM "InternshipTasks" t JOIN "InternshipAssignments" a ON a."AssignmentID"=t."AssignmentID"
 WHERE t."TaskID"=$1 AND a."StudentID"=$2 ${lock?'FOR UPDATE OF t FOR SHARE OF a':''}`,[taskId,studentId])).rows[0];

export const taskMetadata = async (c:PoolClient,ids:number[],studentId:number) => (await c.query(`SELECT t."TaskID" AS id,${canSubmitSql} AS "canSubmit",
 CASE WHEN UPPER(t."Status") IN ('DONE','COMPLETED') THEN 100 ELSE COALESCE(
  (SELECT u."PercentComplete" FROM "TaskProgressUpdates" u WHERE u."TaskID"=t."TaskID" AND u."UpdatedByStudentID"=$2 ORDER BY u."UpdateID" DESC LIMIT 1),0) END AS "percentComplete",
 (SELECT count(*)::int FROM "TaskProgressUpdates" u WHERE u."TaskID"=t."TaskID" AND u."UpdatedByStudentID"=$2) AS "submissionCount",
 (SELECT to_jsonb(latest) FROM (${submissionSelect} WHERE u."TaskID"=t."TaskID" AND u."UpdatedByStudentID"=$2 ORDER BY u."UpdateID" DESC LIMIT 1) latest) AS "latestSubmission"
 FROM "InternshipTasks" t JOIN "InternshipAssignments" a ON a."AssignmentID"=t."AssignmentID"
 WHERE t."TaskID"=ANY($1::int[]) AND a."StudentID"=$2`,[ids,studentId])).rows;

export const studentTaskProgress = async (c:PoolClient,assignmentId:number|null,studentId:number,semesterId?:number) => (await c.query(`SELECT
 count(*) FILTER (WHERE COALESCE(UPPER(t."Status"),'') NOT IN ('CANCELLED','CANCELED'))::int AS "totalTasks",
 count(*) FILTER (WHERE UPPER(t."Status") IN ('DONE','COMPLETED'))::int AS "completedTasks",
 count(*) FILTER (WHERE UPPER(t."Status") IN ('CANCELLED','CANCELED'))::int AS "cancelledTasks",
 COALESCE(round(100.0 * count(*) FILTER (WHERE UPPER(t."Status") IN ('DONE','COMPLETED')) /
  NULLIF(count(*) FILTER (WHERE COALESCE(UPPER(t."Status"),'') NOT IN ('CANCELLED','CANCELED')),0),2),0)::float8 AS "percentComplete"
 FROM "InternshipTasks" t JOIN "InternshipAssignments" a ON a."AssignmentID"=t."AssignmentID"
 JOIN "StudentEnterpriseCoordination" co USING ("CoordinationID")
 WHERE a."StudentID"=$2 AND ($1::int IS NULL OR a."AssignmentID"=$1)
 AND ($1::int IS NOT NULL OR coalesce(upper(a."Status"),'') NOT IN ('CANCELLED','CANCELED'))
 AND ($3::int IS NULL OR COALESCE(a."OfficialOJTSemesterID",co."OJTSemesterID")=$3)`,[assignmentId,studentId,semesterId??null])).rows[0];

export const submissionCount = async (c:PoolClient,taskId:number,studentId:number) => (await c.query(`SELECT count(*)::int AS total FROM "TaskProgressUpdates" WHERE "TaskID"=$1 AND "UpdatedByStudentID"=$2`,[taskId,studentId])).rows[0].total;

export const submissions = async (c:PoolClient,taskId:number,studentId:number,limit:number,offset:number) => (await c.query(`${submissionSelect} WHERE u."TaskID"=$1 AND u."UpdatedByStudentID"=$2 ORDER BY u."UpdateID" DESC LIMIT $3 OFFSET $4`,[taskId,studentId,limit,offset])).rows;

export const lockActiveStudent = async (c:PoolClient,userId:number) => (await c.query(`SELECT s."StudentID" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID"
 WHERE s."UserID"=$1 AND s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE' FOR SHARE OF s,u`,[userId])).rows[0];

export const latestSubmission = async (c:PoolClient,taskId:number,studentId:number) => (await c.query(`${submissionSelect} WHERE u."TaskID"=$1 AND u."UpdatedByStudentID"=$2 ORDER BY u."UpdateID" DESC LIMIT 1`,[taskId,studentId])).rows[0];

export const createSubmission = async (c:PoolClient,taskId:number,studentId:number,content:string,file?:UploadedFile,hash?:string|null) => (await c.query(`INSERT INTO "TaskProgressUpdates"
 ("TaskID","UpdatedByStudentID","UpdateDate","ProgressDescription","PercentComplete","AttachmentName","AttachmentMimeType","AttachmentContent","AttachmentSha256")
 VALUES ($1,$2,clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh',$3,100,$4,$5,$6,$7) RETURNING "UpdateID"`,
 [taskId,studentId,content,file?.fileName??null,file?.mimeType??null,file?.content??null,hash??null])).rows[0];

export const completeTask = (c:PoolClient,taskId:number) => c.query('UPDATE "InternshipTasks" SET "Status"=\'DONE\' WHERE "TaskID"=$1',[taskId]);

export const submissionById = async (c:PoolClient,id:number) => (await c.query(`${submissionSelect} WHERE u."UpdateID"=$1`,[id])).rows[0];
