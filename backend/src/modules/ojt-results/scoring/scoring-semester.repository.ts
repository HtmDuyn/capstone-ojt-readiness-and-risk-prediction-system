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
