import { query } from '../../../config/database';
import { calculatedEligibilitySql } from '../../eligibility/official-results/frontend-results.repository';

export type OverviewGroup = {
  cohortId: number | null;
  cohortName: string | null;
  cohortCode: string | null;
  total: number;
  eligible: number;
  notEligible: number;
  insufficientData: number;
  awaitingConfirmation: number;
  evaluationEligible: number;
  evaluationNotEligible: number;
  reviewRequired: number;
  staleConfirmations: number;
};

export function queryStudentOverview(majorId: number | null, cohortId: number | null, academicPeriodId: number | null) {
  return query<OverviewGroup>(
    `WITH student_status AS MATERIALIZED (
       SELECT p."CohortID" AS "cohortId",c."Name" AS "cohortName",c."CohortCode" AS "cohortCode",
         ${calculatedEligibilitySql('s')} AS saved
       FROM "Students" s
       JOIN "Users" u ON u."UserID"=s."UserID"
       LEFT JOIN "TrainingPrograms" program ON program."ProgramID"=s."ProgramID"
       LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID"
       LEFT JOIN "Cohorts" c ON c."CohortID"=p."CohortID"
       WHERE s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE'
         AND ($1::int IS NULL OR program."SpecializationID"=$1)
         AND ($2::int IS NULL OR p."CohortID"=$2)
         AND ($3::int IS NULL OR p."CurrentAcademicPeriodID"=$3)
     ), categorized AS (
       SELECT *,
         CASE WHEN saved IS NULL OR COALESCE((saved->>'isStale')::boolean,false) THEN 'AWAITING_CONFIRMATION'
           WHEN saved->>'status'='REVIEW_REQUIRED' THEN 'INSUFFICIENT_DATA'
           ELSE saved->>'status' END AS category,
         CASE WHEN saved IS NULL OR COALESCE((saved->>'isStale')::boolean,false) THEN 'NOT_CHECKED'
           ELSE saved->>'status' END AS evaluation_status
       FROM student_status
     )
     SELECT "cohortId","cohortName","cohortCode",count(*)::int AS total,
       count(*) FILTER (WHERE category='ELIGIBLE')::int AS eligible,
       count(*) FILTER (WHERE category='NOT_ELIGIBLE')::int AS "notEligible",
       count(*) FILTER (WHERE category='INSUFFICIENT_DATA')::int AS "insufficientData",
       count(*) FILTER (WHERE category='AWAITING_CONFIRMATION')::int AS "awaitingConfirmation",
       count(*) FILTER (WHERE evaluation_status='ELIGIBLE')::int AS "evaluationEligible",
       count(*) FILTER (WHERE evaluation_status='NOT_ELIGIBLE')::int AS "evaluationNotEligible",
       count(*) FILTER (WHERE evaluation_status='REVIEW_REQUIRED')::int AS "reviewRequired",
       0::int AS "staleConfirmations"
     FROM categorized GROUP BY "cohortId","cohortName","cohortCode"
     ORDER BY "cohortId" NULLS LAST`,
    [majorId, cohortId, academicPeriodId],
  );
}
