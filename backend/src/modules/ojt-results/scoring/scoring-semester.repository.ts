export function scoringSemesterJoin(evaluation: 'ev' | 't' = 'ev') {
  // Previously published results retain the term in the transcript.
  return `LEFT JOIN LATERAL (
    SELECT term."OJTSemesterID"
    FROM "StudentCourseResults" history
    JOIN "OJTSemesters" term ON term."AcademicPeriodID"=history."AcademicPeriodID"
    WHERE history."StudentID"=a."StudentID" AND history."SourceReference"='OJT_PUBLICATION:'||${evaluation}."EvaluationID"
    ORDER BY history."ResultID" DESC LIMIT 1
  ) recorded_term ON true
  LEFT JOIN "OJTSemesters" scoring_term ON scoring_term."OJTSemesterID"=
    COALESCE(recorded_term."OJTSemesterID",a."OfficialOJTSemesterID",co."OJTSemesterID")`;
}
