import type { PoolClient } from 'pg';

export function officialInternshipPeriodSql(studentId: string, recruitmentSemesterId: string, coordinationId: string) {
  // A tagged round takes priority. Legacy and direct coordination use the academic plan.
  return `SELECT target."AcademicPeriodID"
    FROM "OJTSemesters" recruitment
    LEFT JOIN LATERAL (
      SELECT official."AcademicPeriodID"
      FROM "StudentEnterpriseCoordination" coordination
      JOIN "OJTRegistrations" registration USING ("RegistrationID")
      LEFT JOIN "JobApplications" application ON application."ApplicationID"=coordination."ApplicationID"
      LEFT JOIN "RecruitmentPosts" post ON post."PostID"=application."PostID"
      LEFT JOIN "OJTRegistrationWindows" intake ON intake."WindowID"=registration."WindowID"
      LEFT JOIN "RecruitmentWindows" round ON round."WindowID"=COALESCE(post."WindowID",intake."RecruitmentRoundID")
        AND round."OJTSemesterID"=recruitment."OJTSemesterID"
      JOIN "OJTSemesters" official ON official."OJTSemesterID"=COALESCE(round."OfficialOJTSemesterID",intake."OfficialOJTSemesterID")
      WHERE coordination."CoordinationID"=${coordinationId}
    ) round_target ON true
    LEFT JOIN LATERAL (
      SELECT semester."AcademicPeriodID" AS id
      FROM "StudentCourseResults" enrollment JOIN "Courses" course USING ("CourseID")
      JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
      JOIN "AcademicPeriods" semester ON semester."AcademicPeriodID"=COALESCE(period."ParentPeriodID",period."AcademicPeriodID")
      WHERE enrollment."StudentID"=${studentId} AND enrollment."Status"='IN_PROGRESS'
        AND upper(btrim(course."CourseCode"))='OJT202'
        AND (enrollment."SourceReference" IS DISTINCT FROM 'AUTO_OJT_ENROLLMENT'
          OR semester."AcademicPeriodID"<>recruitment."AcademicPeriodID")
        AND semester."Status" NOT IN ('CLOSED','ARCHIVED')
        AND semester."EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      ORDER BY (enrollment."SourceReference" IS DISTINCT FROM 'AUTO_OJT_ENROLLMENT') DESC,
        enrollment."AttemptNumber" DESC,enrollment."ResultID" DESC LIMIT 1
    ) enrolled ON round_target."AcademicPeriodID" IS NULL
    LEFT JOIN "StudentAcademicPlacements" placement ON placement."StudentID"=${studentId}
    LEFT JOIN "CohortCurriculumPeriods" planned
      ON planned."CohortID"=placement."CohortID" AND planned."GroupCode"=placement."GroupCode"
      AND planned."CurriculumSemester"=6
    JOIN "AcademicPeriods" target
      ON target."AcademicPeriodID"=COALESCE(round_target."AcademicPeriodID",enrolled.id,planned."AcademicPeriodID")
    WHERE recruitment."OJTSemesterID"=${recruitmentSemesterId}
      AND target."Kind"='SEMESTER' AND target."Status" NOT IN ('CLOSED','ARCHIVED')
      AND target."EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
}

export async function officialInternshipPeriod(c: PoolClient, studentId: number, recruitmentSemesterId: number, coordinationId: number) {
  const { rows: [row] } = await c.query<{ AcademicPeriodID: number }>(
    officialInternshipPeriodSql('$1', '$2', '$3'), [studentId, recruitmentSemesterId, coordinationId],
  );
  return row?.AcademicPeriodID;
}
