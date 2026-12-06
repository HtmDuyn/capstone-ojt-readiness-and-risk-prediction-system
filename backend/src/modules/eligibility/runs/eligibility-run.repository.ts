import type { PoolClient } from 'pg';
import { latestOjt202PassedSql } from '../official-results/frontend-results.repository';

export const passedOjt202StudentIds = async (c:PoolClient,ids:number[]) =>
  (await c.query(`SELECT s."StudentID" FROM "Students" s WHERE s."StudentID"=ANY($1::int[]) AND ${latestOjt202PassedSql('s')}`,[ids])).rows.map(row=>row.StudentID as number);

export const programPolicySource = async (c:PoolClient,id:number) => (await c.query('SELECT p."Status",eligibility."Credits" FROM "TrainingPrograms" p LEFT JOIN "ProgramEligibilityCredits" eligibility USING("ProgramID") WHERE p."ProgramID"=$1',[id])).rows[0];

export const createFixedRule = async (c:PoolClient,programId:number,minCredits:number,maxUnpassed:number,actorId:number) => (await c.query(`INSERT INTO "OJTRuleSets" ("ProgramID","Version","Name","MinCredits","MaxUnpassedCourses","Status","CreatedBy","PublishedBy","PublishedAt") SELECT $1,COALESCE(max("Version"),0)+1,$2,$3,$4,'PUBLISHED',$5,$5,now() FROM "OJTRuleSets" WHERE "ProgramID"=$1 AND "OJTSemesterID" IS NULL RETURNING *`,[programId,'Ngưỡng OJT theo khung chương trình',minCredits,maxUnpassed,actorId])).rows[0];

export const activateRule = (c:PoolClient,programId:number,ruleId:number) => c.query('INSERT INTO "OJTActiveRuleSets" ("ProgramID","ScopeSemesterID","RuleSetID") VALUES ($1,0,$2)',[programId,ruleId]);

export const runChecks = async (c:PoolClient,runId:number) => (await c.query(`SELECT e."CheckID" AS "checkId",e."CheckedAt" AS "checkedAt",e."Result" AS result,f."ConfirmedAt" AS "confirmedAt",s."StudentCode" AS "studentCode",u."FullName" AS "fullName" FROM "EligibilityChecks" e JOIN "Students" s ON s."StudentID"=e."StudentID" JOIN "Users" u ON u."UserID"=s."UserID" LEFT JOIN "EligibilityConfirmations" f ON f."CheckID"=e."CheckID" WHERE e."RunID"=$1 ORDER BY e."StudentID"`,[runId])).rows;

export const runByKey = async (c:PoolClient,key:string) => (await c.query('SELECT * FROM "EligibilityCheckRuns" WHERE "IdempotencyKey"=$1',[key])).rows[0];

export const semesterExists = async (c:PoolClient,id:number) => (await c.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1',[id])).rowCount;

export const scopeCount = async (c:PoolClient,kind:'program'|'cohort',ids:number[]) => {const config=kind==='program'?{table:'TrainingPrograms',column:'ProgramID'}:{table:'Cohorts',column:'CohortID'};return (await c.query(`SELECT 1 FROM "${config.table}" WHERE "${config.column}"=ANY($1::int[])`,[ids])).rowCount;};

export const scopedStudents = async (c:PoolClient,programIds:number[]|null,cohortIds:number[]|null,studentIds:number[]|null,groupCodes:string[]|null) => (await c.query(`SELECT s."StudentID",s."ProgramID" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID" WHERE s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE' AND ($1::int[] IS NULL OR s."ProgramID"=ANY($1)) AND ($2::int[] IS NULL OR p."CohortID"=ANY($2)) AND ($3::int[] IS NULL OR s."StudentID"=ANY($3)) AND ($4::text[] IS NULL OR p."GroupCode"=ANY($4)) ORDER BY s."StudentID"`,[programIds,cohortIds,studentIds,groupCodes])).rows;

export const createRun = async (c:PoolClient,semesterId:number,scope:unknown,key:string,hash:string,actorId:number) => (await c.query('INSERT INTO "EligibilityCheckRuns" ("OJTSemesterID","Scope","IdempotencyKey","RequestHash","CreatedBy") VALUES ($1,$2,$3,$4,$5) RETURNING *',[semesterId,JSON.stringify(scope),key,hash,actorId])).rows[0];

export const createRunStudents = (c:PoolClient,runId:number,ids:number[],semesterId:number) => c.query(`INSERT INTO "EligibilityRunStudents" ("RunID","StudentID","ProgramID","RuleSetID") SELECT $1,s."StudentID",s."ProgramID",rule."RuleSetID" FROM "Students" s LEFT JOIN LATERAL (SELECT a."RuleSetID" FROM "OJTActiveRuleSets" a WHERE a."ProgramID"=s."ProgramID" AND a."ScopeSemesterID" IN (0,$3) ORDER BY a."ScopeSemesterID" DESC LIMIT 1) rule ON true WHERE s."StudentID"=ANY($2::int[]) ORDER BY s."StudentID"`,[runId,ids,semesterId]);

export const completeRunStudent = (c:PoolClient,runId:number,studentId:number,checkId:number) => c.query('UPDATE "EligibilityRunStudents" SET "Status"=\'COMPLETED\',"CheckID"=$3 WHERE "RunID"=$1 AND "StudentID"=$2',[runId,studentId,checkId]);

export const completeRun = (c:PoolClient,runId:number) => c.query('UPDATE "EligibilityCheckRuns" SET "Status"=\'COMPLETED\',"CompletedAt"=now() WHERE "RunID"=$1',[runId]);

export const nextRunItem = async (c:PoolClient) => (await c.query(`SELECT s.*,r."OJTSemesterID",r."CreatedBy" FROM "EligibilityRunStudents" s JOIN "EligibilityCheckRuns" r ON r."RunID"=s."RunID" WHERE s."Status"='PENDING' ORDER BY s."RunID",s."StudentID" LIMIT 1 FOR UPDATE OF s SKIP LOCKED`)).rows[0];

export const markRunRunning = (c:PoolClient,runId:number) => c.query(`UPDATE "EligibilityCheckRuns" SET "Status"='RUNNING' WHERE "RunID"=$1`,[runId]);

export const savepoint = (c:PoolClient) => c.query('SAVEPOINT eligibility_item');

export const releaseSavepoint = (c:PoolClient) => c.query('RELEASE SAVEPOINT eligibility_item');

export const rollbackSavepoint = (c:PoolClient) => c.query('ROLLBACK TO SAVEPOINT eligibility_item');

export const studentProgram = async (c:PoolClient,id:number) => (await c.query('SELECT "ProgramID" FROM "Students" WHERE "StudentID"=$1',[id])).rows[0];

export const ruleById = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "OJTRuleSets" WHERE "RuleSetID"=$1',[id])).rows[0];

export const failRunStudent = (c:PoolClient,runId:number,studentId:number,code:string,message:string) => c.query(`UPDATE "EligibilityRunStudents" SET "Status"='FAILED',"ErrorCode"=$3,"ErrorMessage"=$4 WHERE "RunID"=$1 AND "StudentID"=$2`,[runId,studentId,code,message]);

export const finalizeRun = (c:PoolClient,runId:number) => c.query(`UPDATE "EligibilityCheckRuns" r SET "Status"=CASE WHEN EXISTS(SELECT 1 FROM "EligibilityRunStudents" s WHERE s."RunID"=r."RunID" AND s."Status"='FAILED') THEN 'COMPLETED_WITH_ERRORS' ELSE 'COMPLETED' END,"CompletedAt"=now() WHERE r."RunID"=$1 AND NOT EXISTS(SELECT 1 FROM "EligibilityRunStudents" s WHERE s."RunID"=r."RunID" AND s."Status"='PENDING')`,[runId]);
