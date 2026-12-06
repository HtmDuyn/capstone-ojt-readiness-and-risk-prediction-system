import type { PoolClient } from 'pg';

// Shared by the QHDN "Kết quả" column, its filters, and transcript publication.
export const ojtOutcomeSql = (evaluation='ev',program='curriculum') => `CASE
 WHEN ${program}."OjtPassScore" IS NULL OR ${evaluation}."OverallScore" IS NULL THEN NULL
 WHEN ${evaluation}."OverallScore">=${program}."OjtPassScore" THEN 'PASSED' ELSE 'FAILED' END`;

export const currentScoringPeriod = async (c:PoolClient) => (await c.query(`SELECT period."AcademicPeriodID",
 to_char(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh',
 'YYYY-MM-DD"T"HH24:MI:SS.US') AS "EvaluatedAt"
 FROM "AcademicPeriods" period
 WHERE period."Kind"='SEMESTER'
 AND (statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
 BETWEEN period."StartDate" AND period."EndDate"
 ORDER BY period."StartDate" DESC,period."AcademicPeriodID" DESC LIMIT 1`)).rows[0];
