import type { PoolClient } from 'pg';
import { currentProgramSemesterSql,transcriptSemesterSql } from '../../students/profiles/student-semester.sql';
import { latestOjt202PassedSql,PASSED_OJT202_REASON } from '../../eligibility/official-results/frontend-results.repository';

export type ImportKind = 'STUDENT' | 'CURRICULUM';

export const countImportRequests = async (client: PoolClient, kind: ImportKind, id?: number) =>
  (await client.query<{ n: number }>('SELECT count(*)::int n FROM "AcademicImportRequests" WHERE "Kind"=$1 AND ($2::int IS NULL OR "ImportID"=$2)', [kind, id ?? null])).rows[0].n;

export const findImportRequests = async (client: PoolClient, kind: ImportKind, limit: number, offset: number, id?: number) =>
  (await client.query(`SELECT * FROM "AcademicImportRequests" WHERE "Kind"=$1 AND ($2::int IS NULL OR "ImportID"=$2) ORDER BY "ImportID" DESC LIMIT $3 OFFSET $4`,
    [kind, id ?? null, id ? 1 : limit, id ? 0 : offset])).rows;

export const findImportedStudents = async (client: PoolClient, batchId: string) =>
  (await client.query(`SELECT r."RowNumber" AS "rowNumber",r."SourceCode" AS "studentCode",r."UserID" AS "userId",s."StudentID" AS "studentId",s."Status" AS "studentStatus",ojt."OJTSemesterID" AS "ojtSemesterId",r."Action" AS action,
    ${latestOjt202PassedSql('s')} AS "hasPassedOjt202",
    ${currentProgramSemesterSql('placement')} AS "currentSemester",${transcriptSemesterSql()} AS "actualSemester",
    COALESCE(saved."Status"='ELIGIBLE' AND saved."Result"->'reasons' @> jsonb_build_array($2::text),false) AS "ojt202EligibilityAssigned",
    u."FullName" AS "fullName",u."Email" AS email,u."Status" AS "accountStatus",u."MustChangePassword" AS "mustChangePassword",u."TemporaryPasswordExpiresAt" AS "temporaryPasswordExpiresAt",
    mail."EmailID"::text AS "emailId",CASE WHEN r."Action"='CREATED' THEN COALESCE(mail."Status",'NOT_QUEUED') ELSE 'NOT_QUEUED' END AS "emailStatus",mail."SentAt" AS "emailSentAt",
    mail."LastError" AS "emailLastError"
    FROM "AccountImportRows" r JOIN "Users" u ON u."UserID"=r."UserID" LEFT JOIN "Students" s ON s."UserID"=r."UserID"
    LEFT JOIN "StudentOJTCalculatedResults" saved ON saved."StudentID"=s."StudentID"
    LEFT JOIN "StudentAcademicPlacements" placement ON placement."StudentID"=s."StudentID"
    LEFT JOIN "CohortCurriculumPeriods" target ON target."CohortID"=placement."CohortID" AND target."GroupCode"=placement."GroupCode" AND target."CurriculumSemester"=6
    LEFT JOIN "OJTSemesters" ojt ON ojt."AcademicPeriodID"=target."AcademicPeriodID"
    LEFT JOIN LATERAL (SELECT e."EmailID",e."Status",e."SentAt",e."LastError" FROM "EmailOutbox" e WHERE e."UserID"=r."UserID" AND e."Kind"='ACCOUNT' AND r."Action"='CREATED' ORDER BY e."EmailID" DESC LIMIT 1) mail ON true
    WHERE r."BatchID"=$1 ORDER BY r."RowNumber"`, [batchId, PASSED_OJT202_REASON])).rows;

export const findImportRequestByKey = async (client: PoolClient, kind: ImportKind, userId: number, key: string) =>
  (await client.query('SELECT * FROM "AcademicImportRequests" WHERE "Kind"=$1 AND "CreatedBy"=$2 AND "IdempotencyKey"=$3', [kind, userId, key])).rows[0];

export const insertValidatedImportRequest = (client: PoolClient, kind: ImportKind, key: string, hash: string, payload: unknown, preview: unknown, userId: number) =>
  client.query(`INSERT INTO "AcademicImportRequests"("Kind","IdempotencyKey","RequestHash","Payload","Preview","CreatedBy") VALUES($1,$2,$3,$4,$5,$6)
    ON CONFLICT("Kind","CreatedBy","IdempotencyKey") DO NOTHING`, [kind, key, hash, JSON.stringify(payload), JSON.stringify(preview), userId]);

export const findImportRequestById = async (client: PoolClient, id: number, kind: ImportKind) =>
  (await client.query('SELECT * FROM "AcademicImportRequests" WHERE "ImportID"=$1 AND "Kind"=$2', [id, kind])).rows[0];

export const markImportRequestCommitted = (client: PoolClient, id: number, result: Record<string, any>, kind: ImportKind) =>
  client.query(`UPDATE "AcademicImportRequests" SET "Status"='COMMITTED',"Result"=$2,"CommittedAt"=clock_timestamp(),
    "AccountBatchID"=$3,"AcademicBatchID"=$4 WHERE "ImportID"=$1`,
    [id, JSON.stringify(result), kind === 'STUDENT' ? result.batchId : null, kind === 'STUDENT' ? result.academicImportId : result.batchId]);

export const accountBelongsToCommittedStudentImport = async (client: PoolClient, id: number, email: string) =>
  Boolean((await client.query(`SELECT 1 FROM "AcademicImportRequests" i JOIN "AccountImportRows" r ON r."BatchID"=i."AccountBatchID"
    JOIN "Users" u ON u."UserID"=r."UserID" WHERE i."ImportID"=$1 AND i."Kind"='STUDENT' AND i."Status"='COMMITTED' AND lower(u."Email")=$2 AND r."Action"='CREATED'`, [id, email])).rowCount);

export const retryStudentImportAccountEmail = async (client: PoolClient, email: string) =>
  (await client.query<{ id: string }>(`UPDATE "EmailOutbox" e SET "Status"='PENDING',"Attempts"=0,"NextAttemptAt"=now(),"LastError"=NULL
    WHERE e."EmailID"=(SELECT latest."EmailID" FROM "EmailOutbox" latest WHERE lower(latest."Recipient")=$1 AND latest."Kind"='ACCOUNT' ORDER BY latest."EmailID" DESC LIMIT 1)
    AND e."Status"='FAILED' AND e."ExpiresAt">now() AND e."EncryptedPayload" IS NOT NULL
    AND EXISTS(SELECT 1 FROM "Users" u WHERE u."UserID"=e."UserID" AND u."MustChangePassword" AND u."TemporaryPasswordExpiresAt">now() AND u."Status"='ACTIVE' AND lower(u."Email")=lower(e."Recipient")) RETURNING "EmailID"::text AS id`, [email])).rows[0]?.id;
