import type { PoolClient } from 'pg';

export const hasInvalidCurriculumStages = async(client:PoolClient) => Boolean((await client.query(`SELECT 1 FROM "CohortCurriculumPeriods" a JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=a."AcademicPeriodID"
    JOIN "CohortGroups" g ON g."CohortID"=a."CohortID" AND g."GroupCode"=a."GroupCode"
    WHERE p."Kind"<>'SEMESTER' OR (a."CurriculumSemester"=0 AND a."AcademicPeriodID"<>g."EntryAcademicPeriodID")
    OR EXISTS(SELECT 1 FROM "CohortCurriculumPeriods" b JOIN "AcademicPeriods" q ON q."AcademicPeriodID"=b."AcademicPeriodID" WHERE b."CohortID"=a."CohortID" AND b."GroupCode"=a."GroupCode" AND b."CurriculumSemester">a."CurriculumSemester" AND q."StartDate"<=p."StartDate") LIMIT 1`)).rowCount);

export const hasPeriodOutsideYearOrParent = async(client:PoolClient) => Boolean((await client.query(`SELECT 1 FROM "AcademicPeriods" p JOIN "AcademicYears" y ON y."AcademicYearID"=p."AcademicYearID"
    LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=p."ParentPeriodID"
    WHERE p."StartDate"<y."StartDate" OR p."EndDate">y."EndDate"
    OR (p."Kind"='BLOCK3' AND (parent."AcademicPeriodID" IS NULL OR parent."Kind"<>'SEMESTER' OR parent."AcademicYearID"<>p."AcademicYearID" OR p."StartDate"<parent."StartDate" OR p."EndDate">parent."EndDate")) LIMIT 1`)).rowCount);

export const hasBlockThreeBeforeBlockTenEnd = async(client:PoolClient) => Boolean((await client.query(`SELECT 1 FROM "AcademicPeriods" block
    JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=block."ParentPeriodID"
    WHERE block."Kind"='BLOCK3' AND parent."Block10EndDate">=block."StartDate" LIMIT 1`)).rowCount);

export const hasOverlappingPeriods = async(client:PoolClient) => Boolean((await client.query(`SELECT 1 FROM "AcademicPeriods" a JOIN "AcademicPeriods" b ON a."AcademicPeriodID"<b."AcademicPeriodID"
    AND a."AcademicYearID"=b."AcademicYearID"
    AND a."ParentPeriodID" IS DISTINCT FROM b."AcademicPeriodID"
    AND b."ParentPeriodID" IS DISTINCT FROM a."AcademicPeriodID"
    AND a."StartDate"<=b."EndDate" AND b."StartDate"<=a."EndDate" LIMIT 1`)).rowCount);

export const hasOjtOutsideYearOrPeriod = async(client:PoolClient) => Boolean((await client.query(`SELECT 1 FROM "OJTSemesters" o JOIN "AcademicYears" y ON y."AcademicYearID"=o."AcademicYearID"
    LEFT JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=o."AcademicPeriodID"
    WHERE o."StartDate"<y."StartDate" OR o."EndDate">y."EndDate"
    OR (o."AcademicPeriodID" IS NOT NULL AND (p."Kind"<>'SEMESTER' OR p."AcademicYearID"<>o."AcademicYearID" OR o."StartDate"<p."StartDate" OR o."EndDate">p."EndDate")) LIMIT 1`)).rowCount);

export const hasInvalidCohortEntry = async(client:PoolClient) => Boolean((await client.query(`SELECT 1 FROM "CohortGroups" g JOIN "Cohorts" c ON c."CohortID"=g."CohortID"
    JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=g."EntryAcademicPeriodID"
    WHERE p."Kind"<>'SEMESTER' OR EXTRACT(YEAR FROM p."StartDate")<c."EnrollmentYear" LIMIT 1`)).rowCount);

export const hasInvalidStudentPlacement = async(client:PoolClient) => Boolean((await client.query(`SELECT 1 FROM "StudentAcademicPlacements" s JOIN "Cohorts" c ON c."CohortID"=s."CohortID"
    JOIN "AcademicPeriods" entry ON entry."AcademicPeriodID"=s."EntryAcademicPeriodID"
    JOIN "AcademicPeriods" current ON current."AcademicPeriodID"=s."CurrentAcademicPeriodID"
    LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=current."ParentPeriodID"
    WHERE entry."Kind"<>'SEMESTER' OR EXTRACT(YEAR FROM entry."StartDate")<c."EnrollmentYear"
    OR entry."StartDate">CASE WHEN current."Kind"='BLOCK3' THEN parent."StartDate" ELSE current."StartDate" END LIMIT 1`)).rowCount);

export const hasMissingCurriculumMapping = async(client:PoolClient) => Boolean((await client.query('SELECT 1 FROM "StudentAcademicPlacements" p WHERE "StudentCurriculumSemester"(p."StudentID",p."CurrentAcademicPeriodID") IS NULL LIMIT 1')).rowCount);

export const updateStudentProgress = (client:PoolClient) => client.query(`UPDATE "Students" student SET "EnrollmentYear"=cohort."EnrollmentYear", "CurrentSemester"=(
    SELECT "StudentCurriculumSemester"(student."StudentID",placement."CurrentAcademicPeriodID")
    ) FROM "StudentAcademicPlacements" placement JOIN "Cohorts" cohort ON cohort."CohortID"=placement."CohortID"
    JOIN "AcademicPeriods" entry ON entry."AcademicPeriodID"=placement."EntryAcademicPeriodID"
    JOIN "AcademicPeriods" current ON current."AcademicPeriodID"=placement."CurrentAcademicPeriodID"
    LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=current."ParentPeriodID"
    WHERE student."StudentID"=placement."StudentID"`);

export const updatePlacementProgress = (client:PoolClient) => client.query(`UPDATE "StudentAcademicPlacements" placement SET "ActualSemester"=(
    SELECT count(*)::integer FROM "AcademicPeriods" semester
    JOIN "AcademicPeriods" entry ON entry."AcademicPeriodID"=placement."EntryAcademicPeriodID"
    JOIN "AcademicPeriods" current ON current."AcademicPeriodID"=placement."CurrentAcademicPeriodID"
    LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=current."ParentPeriodID"
    WHERE semester."Kind"='SEMESTER' AND semester."StartDate">entry."StartDate"
      AND semester."StartDate"<=CASE WHEN current."Kind"='BLOCK3' THEN parent."StartDate" ELSE current."StartDate" END
  )`);

