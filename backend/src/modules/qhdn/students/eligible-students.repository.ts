import { courseProgramSemesterSql } from '../../students/profiles/student-semester.sql';
import type { PoolClient } from 'pg';
import { calculatedEligibilitySql } from '../../eligibility/official-results/frontend-results.repository';
import { recruitmentRoundForStudentSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';
import type { Row } from '../../ojt-registration/windows/window.types';

export async function findEligibleStudents(client: PoolClient, params: Row, page: {page:number;limit:number;offset:number}) {
  const args: unknown[] = [];
  const where: string[] = [
    `s."DeletedAt" IS NULL`,
    `s."Status"='ACTIVE'`,
    `u."Status"='ACTIVE'`,
    `saved."Status"='ELIGIBLE'`,
    `latest_ojt202."Status" IS DISTINCT FROM 'PASSED'`,
    `COALESCE((((${calculatedEligibilitySql('s')}) ->> 'isStale')::boolean),true)=false`,
    `target."Status" IN ('ACTIVE','OPEN','CLOSED')`,
  ];
  const add = (column: string, value: unknown) => {
    args.push(value);
    where.push(`${column}=$${args.length}`);
  };
  for (const [key, column] of Object.entries({
    ojtSemesterId: 'target."OJTSemesterID"', studentId: 's."StudentID"',
    programId: 's."ProgramID"', cohortId: 'placement."CohortID"',
  })) if (params[key] !== undefined) add(column, params[key]);
  if (params.handoffId !== undefined) {
    args.push(params.handoffId);
    where.push(`EXISTS (SELECT 1 FROM ojt_history."StudentEligibilityItems" history WHERE history."HandoffID"=$${args.length}
      AND history."StudentID"=s."StudentID" AND history."OJTSemesterID"=target."OJTSemesterID")`);
  }
  if (params.groupCode !== undefined) add('placement."GroupCode"', params.groupCode);
  const registrationStatus = `CASE WHEN r."Status"='HANDED_OFF' THEN 'LEGACY_REVIEW_REQUIRED'
    ELSE COALESCE(r."Status",'NOT_REGISTERED') END`;
  if (params.registrationStatus !== undefined) add(registrationStatus,
    params.registrationStatus);
  if (params.search !== undefined) {
    args.push('%' + params.search + '%');
    where.push(`(s."StudentCode" ILIKE $${args.length} OR u."FullName" ILIKE $${args.length} OR u."Email" ILIKE $${args.length})`);
  }
    const from = `FROM "Students" s
      JOIN "Users" u ON u."UserID"=s."UserID"
      JOIN "StudentOJTCalculatedResults" saved ON saved."StudentID"=s."StudentID"
      LEFT JOIN LATERAL (
        SELECT history."Status"
        FROM "StudentCourseResults" history
        JOIN "Courses" course USING ("CourseID")
        LEFT JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=history."AcademicPeriodID"
        WHERE history."StudentID"=s."StudentID" AND upper(btrim(course."CourseCode"))='OJT202'
        ORDER BY history."AttemptNumber" DESC,period."StartDate" DESC NULLS LAST,history."ResultID" DESC
        LIMIT 1
      ) latest_ojt202 ON true
      LEFT JOIN "TrainingPrograms" program ON program."ProgramID"=s."ProgramID"
      LEFT JOIN "StudentAcademicPlacements" placement ON placement."StudentID"=s."StudentID"
      LEFT JOIN "Cohorts" cohort ON cohort."CohortID"=placement."CohortID"
      LEFT JOIN LATERAL (${recruitmentRoundForStudentSql}) open_target ON true
      LEFT JOIN "OJTSemesters" target ON target."OJTSemesterID"=COALESCE(
        open_target."OJTSemesterID",
        (SELECT registration."OJTSemesterID"
         FROM "OJTRegistrations" registration
         JOIN "OJTSemesters" registration_term ON registration_term."OJTSemesterID"=registration."OJTSemesterID"
         WHERE registration."StudentID"=s."StudentID"
           AND registration_term."Status" IN ('ACTIVE','OPEN','CLOSED')
         ORDER BY registration_term."EndDate" DESC NULLS LAST,registration."RegistrationID" DESC
         LIMIT 1),
        (SELECT available_term."OJTSemesterID"
         FROM "OJTSemesters" available_term
         WHERE available_term."Status" IN ('ACTIVE','OPEN','CLOSED')
         ORDER BY CASE WHEN available_term."Status" IN ('ACTIVE','OPEN') THEN 0 ELSE 1 END,
                  available_term."EndDate" DESC NULLS LAST,available_term."OJTSemesterID" DESC
         LIMIT 1)
      )
      LEFT JOIN LATERAL (
        SELECT registration.* FROM "OJTRegistrations" registration
        WHERE registration."StudentID"=s."StudentID" AND registration."OJTSemesterID"=target."OJTSemesterID"
        ORDER BY registration."RegistrationID" DESC LIMIT 1
      ) r ON true
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;
    const total = (await client.query(`SELECT count(*)::int AS total ${from}`, args)).rows[0].total;
    const items = (await client.query(`SELECT s."StudentID" AS id,s."StudentID" AS "studentId",
      s."StudentCode" AS "studentCode",u."FullName" AS "fullName",u."Email" AS email,
      s."ProgramID" AS "programId",program."ProgramName" AS "programName",
      placement."CohortID" AS "cohortId",cohort."Name" AS "cohortName",placement."GroupCode" AS "groupCode",
      target."OJTSemesterID" AS "ojtSemesterId",target."Name" AS "semesterName",
      CASE WHEN target."Status"='OPEN' THEN 'ACTIVE' ELSE target."Status" END AS "semesterStatus",
      COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'resultId',history."ResultID",'courseCode',course."CourseCode",'courseName',course."CourseName",
        'semesterTaken',${courseProgramSemesterSql('history."StudentID"','history."CourseID"')},'periodName',period."Name",'score',history."Score",
        'grade',history."Grade",'status',history."Status")
        ORDER BY ${courseProgramSemesterSql('history."StudentID"','history."CourseID"')},course."CourseCode",history."AttemptNumber")
        FROM "StudentCourseResults" history
        JOIN "Courses" course USING ("CourseID")
        LEFT JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
        WHERE history."StudentID"=s."StudentID"
      ),'[]'::jsonb) AS "academicHistory",
      r."RegistrationID" AS "registrationId",${registrationStatus} AS "registrationStatus"
      ${from} ORDER BY s."StudentCode",s."StudentID"
      LIMIT $${args.length + 1} OFFSET $${args.length + 2}`, [...args,page.limit,page.offset])).rows;
    return { ojtSemesterId: params.ojtSemesterId === undefined ? null : Number(params.ojtSemesterId),
      items,total,page:page.page,limit:page.limit };
}
