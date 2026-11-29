import type { PoolClient } from 'pg';
import { ensureOjtSemesterForPeriod } from '../academic/ojt-semester-link';
import { invalid } from '../students/student.validation';

// EvaluatedAt is a timestamp WITHOUT time zone. Store the Vietnam wall clock
// explicitly so the scoring date does not depend on the Node/Postgres timezone.
export async function scoringInstant(c: PoolClient): Promise<string> {
  const row = (await c.query(`SELECT period."AcademicPeriodID",
      to_char(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh',
        'YYYY-MM-DD"T"HH24:MI:SS.US') AS "EvaluatedAt"
    FROM "AcademicPeriods" period
    WHERE period."Kind"='SEMESTER'
      AND (statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
        BETWEEN period."StartDate" AND period."EndDate"
    ORDER BY period."StartDate" DESC,period."AcademicPeriodID" DESC LIMIT 1`)).rows[0];
  if (!row) throw invalid('Không tìm thấy học kỳ tại thời điểm gửi điểm. Vui lòng kiểm tra lịch học kỳ.', 409, 'SCORING_SEMESTER_NOT_FOUND');
  // A calendar semester may not yet have been used for recruitment.
  await ensureOjtSemesterForPeriod(c, row.AcademicPeriodID);
  return row.EvaluatedAt;
}

// Reads and publication must resolve the SAME semester from the saved scoring
// date, never from today's date or a future recruitment/assignment semester.
export function scoringSemesterJoin(evaluation: 'ev' | 't' = 'ev') { return `LEFT JOIN LATERAL (
  SELECT o.* FROM "OJTSemesters" o
  LEFT JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=o."AcademicPeriodID"
  WHERE (period."Kind"='SEMESTER'
      AND ${evaluation}."EvaluatedAt"::date BETWEEN period."StartDate" AND period."EndDate")
    OR (o."AcademicPeriodID" IS NULL
      AND ${evaluation}."EvaluatedAt"::date BETWEEN o."StartDate" AND o."EndDate")
  ORDER BY (o."AcademicPeriodID" IS NOT NULL) DESC,
    COALESCE(period."StartDate",o."StartDate") DESC,o."OJTSemesterID" DESC
  LIMIT 1) scoring_term ON true`; }
