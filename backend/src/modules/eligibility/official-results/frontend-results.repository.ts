import type { PoolClient } from 'pg';
import { recruitmentRosterSql } from '../recruitment-roster/recruitment-roster.repository';

export const PASSED_OJT202_REASON = 'Đã đạt OJT202 và hoàn tất học phần thực tập.';

// The grade history may contain retakes; only the latest OJT202 attempt decides
// whether the student has already completed OJT and should leave eligibility review.
export const latestOjt202StatusSql = (studentAlias = 's') => `(
  SELECT latest_grade."Status"
  FROM "StudentCourseResults" latest_grade
  JOIN "Courses" latest_course USING ("CourseID")
  LEFT JOIN "AcademicPeriods" latest_period ON latest_period."AcademicPeriodID"=latest_grade."AcademicPeriodID"
  WHERE latest_grade."StudentID"=${studentAlias}."StudentID"
    AND upper(btrim(latest_course."CourseCode"))='OJT202'
  ORDER BY latest_grade."AttemptNumber" DESC, latest_period."StartDate" DESC NULLS LAST, latest_grade."ResultID" DESC
  LIMIT 1
)`;

export const latestOjt202PassedSql = (studentAlias = 's') => `COALESCE(${latestOjt202StatusSql(studentAlias)}='PASSED',false)`;

export const calculatedEligibilitySql = (studentAlias = 's') => `(SELECT result."Result" || jsonb_build_object('source',COALESCE(result."Result"->>'source','FRONTEND'),'batchId',result."BatchID",'savedAt',result."SavedAt",'savedBy',result."SavedBy",
  'isStale',result."ProgramID" IS DISTINCT FROM ${studentAlias}."ProgramID"
    OR (NOT (result."Status"='ELIGIBLE' AND COALESCE(result."Result"->'reasons','[]'::jsonb)
        @> '["${PASSED_OJT202_REASON}"]'::jsonb)
      AND NOT EXISTS (SELECT 1 FROM "ProgramEligibilityCredits" current_credit
        WHERE current_credit."ProgramID"=${studentAlias}."ProgramID"
          AND current_credit."Credits"::numeric=(result."Result"->'rule'->>'minCredits')::numeric))
    OR ${studentAlias}."Status"<>'ACTIVE'
    OR EXISTS(SELECT 1 FROM "StudentCourseResults" history WHERE history."StudentID"=${studentAlias}."StudentID" AND COALESCE(history."UpdatedAt",history."CreatedAt")>result."CheckedAt"
      AND (history."SourceReference" IS DISTINCT FROM 'AUTO_OJT_ENROLLMENT' OR history."Status" IS DISTINCT FROM 'IN_PROGRESS'))
    OR (${latestOjt202PassedSql(studentAlias)}
        AND NOT (result."Status"='ELIGIBLE' AND COALESCE(result."Result"->'reasons','[]'::jsonb)
          @> '["${PASSED_OJT202_REASON}"]'::jsonb)))
  FROM "StudentOJTCalculatedResults" result WHERE result."StudentID"=${studentAlias}."StudentID")`;

export const importedPassedStudents = async (c:PoolClient,ids:number[]) => (await c.query(`SELECT s."StudentID" AS "studentId",s."ProgramID" AS "programId",COALESCE(credits."Credits"::float8,0) AS "minCredits"
 FROM "Students" s JOIN "Users" u USING ("UserID") LEFT JOIN "ProgramEligibilityCredits" credits ON credits."ProgramID"=s."ProgramID"
 WHERE s."StudentID"=ANY($1::int[]) AND s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE' AND ${latestOjt202PassedSql('s')}`,[ids])).rows;

export const existingBatchHash = async (c:PoolClient,actorId:number,key:string) => (await c.query('SELECT "RequestHash","SavedCount" FROM "OJTEligibilityResultBatches" WHERE "SavedBy"=$1 AND "IdempotencyKey"=$2',[actorId,key])).rows[0];

export const createBatch = async (c:PoolClient,key:string,hash:string,actorId:number,count:number,results:unknown) => (await c.query(`INSERT INTO "OJTEligibilityResultBatches" ("IdempotencyKey","RequestHash","SavedBy","SavedCount","Results") VALUES ($1,$2,$3,$4,$5) RETURNING "BatchID","SavedAt"`,[key,hash,actorId,count,JSON.stringify(results)])).rows[0];

export const saveImportedPassedResults = (c:PoolClient,results:unknown,batchId:number,savedAt:Date,actorId:number) => c.query(`INSERT INTO "StudentOJTCalculatedResults"
 ("StudentID","BatchID","ProgramID","Status","Result","CheckedAt","SavedAt","SavedBy")
 SELECT (item->>'studentId')::int,$2,(item->>'programId')::int,'ELIGIBLE',item-'programId',
 (item->>'checkedAt')::timestamptz,$3,$4 FROM jsonb_array_elements($1::jsonb) item
 ON CONFLICT ("StudentID") DO UPDATE SET "BatchID"=EXCLUDED."BatchID","ProgramID"=EXCLUDED."ProgramID","Status"=EXCLUDED."Status","Result"=EXCLUDED."Result",
 "CheckedAt"=EXCLUDED."CheckedAt","SavedAt"=EXCLUDED."SavedAt","SavedBy"=EXCLUDED."SavedBy"`,[JSON.stringify(results),batchId,savedAt,actorId]);

export const recruitmentRosterSummary = async (c:PoolClient,batchId:number) => (await c.query(`SELECT count(*)::int AS "eligibleCount",count(*) FILTER (WHERE "RoundID" IS NOT NULL)::int AS "assignedCount",
 count(*) FILTER (WHERE "RoundID" IS NULL)::int AS "waitingCount" FROM (${recruitmentRosterSql}) derived_roster WHERE "BatchID"=$1`,[batchId])).rows[0];

export const activeAcademicActor = async (c:PoolClient,userId:number) => (await c.query('SELECT r."RoleCode" FROM "Users" u JOIN "Roles" r USING("RoleID") WHERE u."UserID"=$1 AND u."Status"=\'ACTIVE\' FOR SHARE OF u',[userId])).rows[0];

export const lockResultBatchKey = (c:PoolClient,actorId:number,key:string) => c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[`frontend-ojt-results:${actorId}:${key}`]);

export const existingBatch = async (c:PoolClient,actorId:number,key:string) => (await c.query('SELECT * FROM "OJTEligibilityResultBatches" WHERE "SavedBy"=$1 AND "IdempotencyKey"=$2',[actorId,key])).rows[0];

export const lockResultStudents = async (c:PoolClient,ids:number[]) => (await c.query(`SELECT s."StudentID",s."ProgramID",s."Status",u."Status" AS "AccountStatus",
 ${latestOjt202PassedSql('s')} AS "HasPassedOjt202",
 (SELECT max(COALESCE(h."UpdatedAt",h."CreatedAt")) FROM "StudentCourseResults" h WHERE h."StudentID"=s."StudentID") AS "HistoryUpdatedAt"
 FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID"
 WHERE s."StudentID"=ANY($1::int[]) AND s."DeletedAt" IS NULL ORDER BY s."StudentID" FOR UPDATE OF s FOR SHARE OF u`,[ids])).rows;

export const currentResults = async (c:PoolClient,ids:number[]) => (await c.query(`SELECT saved."StudentID",saved."CheckedAt",saved."Status",${calculatedEligibilitySql('s')} AS result,
 ${latestOjt202PassedSql('s')} AS "HasPassedOjt202" FROM "StudentOJTCalculatedResults" saved JOIN "Students" s USING ("StudentID") WHERE saved."StudentID"=ANY($1::int[])`,[ids])).rows;

export const programCreditsFor = async (c:PoolClient,ids:number[]) => (await c.query('SELECT "ProgramID","Credits"::float8 AS "Credits" FROM "ProgramEligibilityCredits" WHERE "ProgramID"=ANY($1::int[])',[ids])).rows;

export const saveResults = (c:PoolClient,records:unknown,batchId:number,savedAt:Date,actorId:number) => c.query(`INSERT INTO "StudentOJTCalculatedResults" ("StudentID","BatchID","ProgramID","Status","Result","CheckedAt","SavedAt","SavedBy")
 SELECT (item->>'studentId')::int,$2,(item->>'programId')::int,item->>'status',item-'programId',(item->>'checkedAt')::timestamptz,$3,$4
 FROM jsonb_array_elements($1::jsonb) item
 ON CONFLICT ("StudentID") DO UPDATE SET "BatchID"=EXCLUDED."BatchID","ProgramID"=EXCLUDED."ProgramID","Status"=EXCLUDED."Status",
 "Result"=EXCLUDED."Result","CheckedAt"=EXCLUDED."CheckedAt","SavedAt"=EXCLUDED."SavedAt","SavedBy"=EXCLUDED."SavedBy"`,[JSON.stringify(records),batchId,savedAt,actorId]);

const resultWhere=`WHERE s."DeletedAt" IS NULL AND ($1::int IS NULL OR s."StudentID"=$1) AND ($2::text IS NULL OR r."Status"=$2)`;

export const resultCount = async (c:PoolClient,studentId:number|null,status:string|null) => (await c.query(`SELECT count(*)::int AS total FROM "StudentOJTCalculatedResults" r JOIN "Students" s USING("StudentID") ${resultWhere}`,[studentId,status])).rows[0].total;

export const resultPage = async (c:PoolClient,studentId:number|null,status:string|null,limit:number,offset:number) => (await c.query(`SELECT ${calculatedEligibilitySql()} AS result,u."FullName" AS "fullName",s."StudentCode" AS "studentCode"
 FROM "StudentOJTCalculatedResults" r JOIN "Students" s USING("StudentID") JOIN "Users" u ON u."UserID"=s."UserID" ${resultWhere}
 ORDER BY r."SavedAt" DESC,s."StudentID" LIMIT $3 OFFSET $4`,[studentId,status,limit,offset])).rows;
