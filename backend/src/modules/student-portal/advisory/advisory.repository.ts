import type { PoolClient } from 'pg';
import { pagedQuery } from '../student-context.repository';

type Paging={page:number;limit:number;offset:number};

export const advisorySchedule = async (c:PoolClient,periodId:number) => (await c.query('SELECT * FROM "OJTAdvisorySchedules" WHERE "AcademicPeriodID"=$1',[periodId])).rows[0];

export const saveAdvisorySchedule = async (c:PoolClient,periodId:number,semesterId:number,sendAt:string,deadline:string,scope:unknown,enabled:boolean,actorId:number) => (await c.query('INSERT INTO "OJTAdvisorySchedules" ("AcademicPeriodID","OJTSemesterID","SendAt","AssessmentDeadline","Scope","Enabled","UpdatedBy") VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT ("AcademicPeriodID") DO UPDATE SET "OJTSemesterID"=$2,"SendAt"=$3,"AssessmentDeadline"=$4,"Scope"=$5,"Enabled"=$6,"UpdatedBy"=$7,"Version"="OJTAdvisorySchedules"."Version"+1,"UpdatedAt"=now() RETURNING *',[periodId,semesterId,sendAt,deadline,JSON.stringify(scope),enabled,actorId])).rows[0];

export const runByKey = async (c:PoolClient,key:string) => (await c.query('SELECT * FROM "OJTAdvisoryRuns" WHERE "IdempotencyKey"=$1',[key])).rows[0];

export const candidateStudents = async (c:PoolClient,selected:number[]|null) => (await c.query(`SELECT s.*,p."CohortID",p."GroupCode",t."SpecializationID" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID" LEFT JOIN "TrainingPrograms" t ON t."ProgramID"=s."ProgramID" WHERE s."Status"='ACTIVE' AND s."DeletedAt" IS NULL AND u."Status"='ACTIVE' AND ($1::int[] IS NULL OR s."StudentID"=ANY($1)) ORDER BY s."StudentID" LIMIT 10001`,[selected])).rows;

export const createRun = async (c:PoolClient,kind:string,key:string,hash:string,request:unknown,actorId:number) => (await c.query('INSERT INTO "OJTAdvisoryRuns" ("Kind","IdempotencyKey","RequestHash","Request","CreatedBy") VALUES ($1,$2,$3,$4,$5) RETURNING "RunID"',[kind,key,hash,JSON.stringify(request),actorId])).rows[0];

export const addRunItem = (c:PoolClient,runId:number,studentId:number) => c.query('INSERT INTO "OJTAdvisoryRunItems" ("RunID","StudentID") VALUES ($1,$2)',[runId,studentId]);

export const runPage = (c:PoolClient,params:Paging,id?:number) => pagedQuery(c,`SELECT "RunID" AS id,"Kind" AS kind,"Status" AS status,"CreatedBy" AS "createdBy",
 ("Request"->>'ojtSemesterId')::int AS "ojtSemesterId",("Request"->>'academicPeriodId')::int AS "academicPeriodId",
 "Request" AS request,("Request"->>'reason') AS reason,
 (SELECT count(*)::int FROM "OJTAdvisoryRunItems" i WHERE i."RunID"="OJTAdvisoryRuns"."RunID") AS "studentCount",
 (SELECT count(*)::int FROM "OJTAdvisoryRunItems" i WHERE i."RunID"="OJTAdvisoryRuns"."RunID" AND i."Status"='COMPLETED') AS "completedCount",
 (SELECT count(*)::int FROM "OJTAdvisoryRunItems" i WHERE i."RunID"="OJTAdvisoryRuns"."RunID" AND i."Status"='FAILED') AS "failedCount",
 "CreatedAt" AS "createdAt","CompletedAt" AS "completedAt" FROM "OJTAdvisoryRuns" WHERE ($1::int IS NULL OR "RunID"=$1)`,[id??null],params.limit,params.offset);

export const itemPage = (c:PoolClient,params:Paging,id:number) => pagedQuery(c,'SELECT "StudentID" AS id,"StudentID" AS "studentId","Status" AS status,"NotificationID" AS "notificationId","ErrorCode" AS "errorCode","Snapshot" AS snapshot FROM "OJTAdvisoryRunItems" WHERE "RunID"=$1',[id],params.limit,params.offset);

export const pendingItem = async (c:PoolClient) => (await c.query(`SELECT i.*,r."Kind",r."Request",r."CreatedBy" FROM "OJTAdvisoryRunItems" i JOIN "OJTAdvisoryRuns" r ON r."RunID"=i."RunID" WHERE i."Status"='PENDING' ORDER BY i."RunID",i."StudentID" LIMIT 1 FOR UPDATE OF i SKIP LOCKED`)).rows[0];

export const savepoint = (c:PoolClient) => c.query('SAVEPOINT advisory_item');

export const releaseSavepoint = (c:PoolClient) => c.query('RELEASE SAVEPOINT advisory_item');

export const rollbackSavepoint = (c:PoolClient) => c.query('ROLLBACK TO SAVEPOINT advisory_item');

export const activeStudent = async (c:PoolClient,id:number) => (await c.query('SELECT s.*,u."Email",u."Status" AS "AccountStatus" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" WHERE s."StudentID"=$1',[id])).rows[0];

export const completeItem = (c:PoolClient,runId:number,studentId:number,snapshot:unknown,notificationId:number) => c.query(`UPDATE "OJTAdvisoryRunItems" SET "Status"='COMPLETED',"Snapshot"=$3,"NotificationID"=$4 WHERE "RunID"=$1 AND "StudentID"=$2`,[runId,studentId,JSON.stringify(snapshot),notificationId]);

export const failItem = (c:PoolClient,runId:number,studentId:number,errorCode:string) => c.query(`UPDATE "OJTAdvisoryRunItems" SET "Status"='FAILED',"ErrorCode"=$3 WHERE "RunID"=$1 AND "StudentID"=$2`,[runId,studentId,errorCode]);

export const settleRun = (c:PoolClient,runId:number) => c.query(`UPDATE "OJTAdvisoryRuns" r SET "Status"=CASE WHEN EXISTS(SELECT 1 FROM "OJTAdvisoryRunItems" i WHERE i."RunID"=r."RunID" AND i."Status"='FAILED') THEN 'COMPLETED_WITH_ERRORS' ELSE 'COMPLETED' END,"CompletedAt"=now() WHERE r."RunID"=$1 AND NOT EXISTS(SELECT 1 FROM "OJTAdvisoryRunItems" i WHERE i."RunID"=r."RunID" AND i."Status"='PENDING')`,[runId]);

export const dueSchedules = async (c:PoolClient) => (await c.query('SELECT * FROM "OJTAdvisorySchedules" WHERE "Enabled" AND "SendAt"<=now() AND "AssessmentDeadline">now() ORDER BY "AcademicPeriodID" LIMIT 10')).rows;
