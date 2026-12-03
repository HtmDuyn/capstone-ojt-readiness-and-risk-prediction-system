import type { PoolClient } from 'pg';

export const findStudyPeriodOwner = (c:PoolClient, params:any[]) => c.query(`WITH owner AS (
    SELECT placement.*,COALESCE(parent."AcademicPeriodID",current_period."AcademicPeriodID") AS current_id,
      COALESCE(parent."StartDate",current_period."StartDate") AS current_start
    FROM "Students" s LEFT JOIN "StudentAcademicPlacements" placement ON placement."StudentID"=s."StudentID"
    LEFT JOIN "AcademicPeriods" current_period ON current_period."AcademicPeriodID"=placement."CurrentAcademicPeriodID"
    LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=current_period."ParentPeriodID"
    WHERE s."StudentID"=$1
  ), candidates AS (
    SELECT p.*,owner.current_id,ojt.enrolled AS "hasOjtEnrollment",
      COALESCE("StudentCurriculumSemester"($1,p."AcademicPeriodID"),
        (SELECT max(r."SemesterTaken") FROM "StudentCourseResults" r JOIN "AcademicPeriods" rp ON rp."AcademicPeriodID"=r."AcademicPeriodID"
          WHERE r."StudentID"=$1 AND COALESCE(rp."ParentPeriodID",rp."AcademicPeriodID")=p."AcademicPeriodID"),
        CASE WHEN p."AcademicPeriodID"=owner.current_id THEN $2::int END) AS stage
    FROM "AcademicPeriods" p CROSS JOIN owner
    CROSS JOIN LATERAL (
      SELECT EXISTS (
        SELECT 1 FROM "StudentCourseResults" r JOIN "Courses" c USING ("CourseID")
        WHERE r."StudentID"=$1 AND r."AcademicPeriodID"=p."AcademicPeriodID"
          AND r."SourceReference"='AUTO_OJT_ENROLLMENT' AND r."Status"='IN_PROGRESS'
          AND upper(c."CourseCode")='OJT202'
      ) AS enrolled
    ) ojt
    WHERE p."Kind"='SEMESTER' AND (ojt.enrolled OR (
      p."StartDate"<=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      AND (owner.current_start IS NULL OR p."StartDate"<=owner.current_start)))
      AND (p."AcademicPeriodID"=owner.current_id
        OR EXISTS (SELECT 1 FROM "CohortCurriculumPeriods" plan WHERE plan."CohortID"=owner."CohortID" AND plan."GroupCode"=owner."GroupCode" AND plan."AcademicPeriodID"=p."AcademicPeriodID")
        OR EXISTS (SELECT 1 FROM "StudentCourseResults" r JOIN "AcademicPeriods" rp ON rp."AcademicPeriodID"=r."AcademicPeriodID" WHERE r."StudentID"=$1 AND COALESCE(rp."ParentPeriodID",rp."AcademicPeriodID")=p."AcademicPeriodID"))
  ) SELECT "AcademicPeriodID" AS id,"PeriodCode" AS code,"Name" AS name,
    to_char("StartDate",'YYYY-MM-DD') AS "startDate",to_char("EndDate",'YYYY-MM-DD') AS "endDate",
    stage AS "curriculumSemester","hasOjtEnrollment",
    COALESCE("AcademicPeriodID"=current_id AND "EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,false) AS "isCurrent"
    FROM candidates ORDER BY "StartDate" DESC,"AcademicPeriodID" DESC`, params);

export const findCurrentPeriodDate = (c:PoolClient, params:any[]) => c.query(`SELECT to_char(LEAST(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh',($1::date+1)::timestamp-interval '1 microsecond'),'YYYY-MM-DD"T"HH24:MI:SS.US') AS cutoff`, params);

export const findStudentOjtSemester = (c:PoolClient, params:any[]) => c.query(`SELECT COALESCE(
      (SELECT "OJTSemesterID" FROM "OJTRegistrations" WHERE "StudentID"=$1 ORDER BY "RegistrationID" DESC LIMIT 1),
      (SELECT o."OJTSemesterID" FROM "OJTSemesters" o
      JOIN "StudentAcademicPlacements" placement ON placement."StudentID"=$1
      JOIN "CohortCurriculumPeriods" map ON map."CohortID"=placement."CohortID" AND map."GroupCode"=placement."GroupCode"
        AND map."AcademicPeriodID"=o."AcademicPeriodID"
      WHERE map."CurriculumSemester"=(SELECT pc."RecommendedSemester" FROM "ProgramCourses" pc JOIN "Courses" course USING("CourseID")
        WHERE pc."ProgramID"=$2 AND upper(course."CourseCode")='OJT202' AND pc."EntryKind"='COURSE' LIMIT 1))) AS "OJTSemesterID"`, params);

export const findPeriodStaffName = (c:PoolClient, params:any[]) => c.query('SELECT "FullName" FROM "Users" WHERE "UserID"=$1', params);
