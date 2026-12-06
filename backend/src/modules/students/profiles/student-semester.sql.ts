import { MAX_PROGRAM_SEMESTER,MIN_TRANSCRIPT_SUBJECTS } from './student-semester.policy';

// Prefer the earliest recorded stage-0 course; if absent, start at stage 1.
// Block 3 shares its parent semester; repeated attempts do not move the starting point.
export const currentProgramSemesterSql = (placement: string, period = `${placement}."CurrentAcademicPeriodID"`) =>
 studentProgramSemesterSql(`${placement}."StudentID"`, period);

export const studentProgramSemesterSql = (studentId: string, period: string) => `(WITH target AS (
 SELECT CASE WHEN period."Kind"='BLOCK3' THEN parent."StartDate" ELSE period."StartDate" END AS start_date
 FROM "AcademicPeriods" period LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=period."ParentPeriodID"
 WHERE period."AcademicPeriodID"=${period} AND period."Kind" IN ('SEMESTER','BLOCK3')
), recorded_stages AS (
 SELECT CASE WHEN recorded_period."Kind"='BLOCK3' THEN recorded_parent."StartDate" ELSE recorded_period."StartDate" END AS start_date,
 ${courseProgramSemesterSql('recorded."StudentID"','recorded."CourseID"')} AS stage
 FROM "StudentCourseResults" recorded
 JOIN "AcademicPeriods" recorded_period ON recorded_period."AcademicPeriodID"=recorded."AcademicPeriodID"
 LEFT JOIN "AcademicPeriods" recorded_parent ON recorded_parent."AcademicPeriodID"=recorded_period."ParentPeriodID"
 WHERE recorded."StudentID"=${studentId} AND recorded_period."Kind" IN ('SEMESTER','BLOCK3')
), entry AS (
 SELECT stage,start_date FROM recorded_stages WHERE stage IN (0,1) AND start_date IS NOT NULL
 ORDER BY stage,start_date LIMIT 1
)
SELECT CASE WHEN entry.start_date IS NOT NULL AND target.start_date>=entry.start_date THEN
 LEAST(${MAX_PROGRAM_SEMESTER},entry.stage+(SELECT count(DISTINCT semester."StartDate")::int FROM "AcademicPeriods" semester
 WHERE semester."Kind"='SEMESTER' AND semester."StartDate">entry.start_date AND semester."StartDate"<=target.start_date)) END
 FROM entry CROSS JOIN target)`;

// Course stages come from the assigned curriculum, independently of calendar periods.
// Ambiguous or absent course stages remain unknown.
export const courseProgramSemesterSql = (studentId: string, courseId: string) => `(SELECT CASE WHEN count(DISTINCT stage.semester)=1 THEN min(stage.semester) END
 FROM "Students" curriculum_student
 CROSS JOIN LATERAL (
   SELECT pc."RecommendedSemester" AS semester FROM "ProgramCourses" pc
   WHERE pc."ProgramID"=curriculum_student."ProgramID" AND pc."CourseID"=${courseId} AND pc."EntryKind"='COURSE'
   UNION ALL
   SELECT cc."Semester" FROM "ProgramCombos" combo JOIN "ComboCourses" cc USING ("ProgramComboID")
   WHERE combo."ProgramID"=curriculum_student."ProgramID" AND combo."CoursesReviewed" AND cc."CourseID"=${courseId}
 ) stage WHERE curriculum_student."StudentID"=${studentId} AND stage.semester BETWEEN 0 AND ${MAX_PROGRAM_SEMESTER})`;

export const transcriptSemesterSql = (studentId = 's."StudentID"') => `(SELECT max(qualified.semester)
 FROM (SELECT stages.semester FROM "StudentCourseResults" result
 CROSS JOIN LATERAL (SELECT ${courseProgramSemesterSql('result."StudentID"','result."CourseID"')} AS semester) stages
 WHERE result."StudentID"=${studentId} AND stages.semester IS NOT NULL
 GROUP BY stages.semester HAVING count(DISTINCT result."CourseID") >= ${MIN_TRANSCRIPT_SUBJECTS}) qualified)`;
