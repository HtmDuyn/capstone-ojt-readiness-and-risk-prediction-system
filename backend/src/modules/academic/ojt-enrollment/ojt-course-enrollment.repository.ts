import { studentProgramSemesterSql } from '../../students/profiles/student-semester.sql';
import type { PoolClient } from 'pg';
import { latestOjt202PassedSql } from '../../eligibility/official-results/frontend-results.repository';

export const enrollmentPeriod = async (c:PoolClient,id:number) => (await c.query(`SELECT period."AcademicPeriodID",period."AcademicYearID",period."Kind",
 COALESCE(period."ParentPeriodID",period."AcademicPeriodID") AS "RootPeriodID"
 FROM "OJTSemesters" term JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=term."AcademicPeriodID"
 WHERE term."OJTSemesterID"=$1 FOR SHARE OF term,period`,[id])).rows[0];

export const relativeSemester = async (c:PoolClient,studentId:number,periodId:number) => (await c.query(`SELECT ${studentProgramSemesterSql('$1','$2')} AS relative`,[studentId,periodId])).rows[0]?.relative;

export const activeStudentForUpdate = async (c:PoolClient,id:number) => (await c.query(`SELECT s."ProgramID" FROM "Students" s WHERE s."StudentID"=$1 AND s."DeletedAt" IS NULL AND s."Status"='ACTIVE' FOR UPDATE`,[id])).rows[0];

export const ojt202Course = async (c:PoolClient,programId:number) => (await c.query(`SELECT pc."CourseID",pc."RecommendedSemester" FROM "ProgramCourses" pc JOIN "Courses" course USING ("CourseID")
 WHERE pc."ProgramID"=$1 AND pc."EntryKind"='COURSE' AND pc."RecommendedSemester"=6
 AND upper(btrim(course."CourseCode"))='OJT202' ORDER BY pc."CourseID" LIMIT 1`,[programId])).rows[0];

export const lockEnrollment = async (c:PoolClient,studentId:number,periodId:number) => c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[`ojt202-enrollment:${studentId}:${periodId}`]);

export const hasPassedOjt202 = async (c:PoolClient,id:number):Promise<boolean> => Boolean((await c.query(`SELECT ${latestOjt202PassedSql('s')} AS passed FROM "Students" s WHERE s."StudentID"=$1`,[id])).rows[0]?.passed);

export const existingEnrollment = async (c:PoolClient,studentId:number,rootId:number) => (await c.query(`SELECT history."ResultID" FROM "StudentCourseResults" history
 JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=history."AcademicPeriodID"
 JOIN "Courses" existing_course ON existing_course."CourseID"=history."CourseID"
 WHERE history."StudentID"=$1 AND upper(btrim(existing_course."CourseCode"))='OJT202'
 AND COALESCE(period."ParentPeriodID",period."AcademicPeriodID")=$2 AND history."Status"='IN_PROGRESS'
 ORDER BY history."AttemptNumber" DESC LIMIT 1`,[studentId,rootId])).rows[0];

export const insertEnrollment = async (c:PoolClient,studentId:number,courseId:number,yearId:number,periodId:number,rootId:number,actorId:number,relative:number) => (await c.query(`INSERT INTO "StudentCourseResults"
 ("StudentID","CourseID","SemesterTaken","AcademicYearID","Status","AcademicPeriodID","AttemptNumber","SourceReference","RecordedBy")
 SELECT $1,$2,$7,$3,'IN_PROGRESS',$4,
 COALESCE((SELECT max(history."AttemptNumber") FROM "StudentCourseResults" history
 JOIN "AcademicPeriods" previous_period ON previous_period."AcademicPeriodID"=history."AcademicPeriodID"
 JOIN "Courses" previous_course ON previous_course."CourseID"=history."CourseID"
 WHERE history."StudentID"=$1 AND upper(btrim(previous_course."CourseCode"))='OJT202'
 AND COALESCE(previous_period."ParentPeriodID",previous_period."AcademicPeriodID")=$5),0)+1,
 'AUTO_OJT_ENROLLMENT',$6
 WHERE NOT EXISTS (SELECT 1 FROM "StudentCourseResults" history
 JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=history."AcademicPeriodID"
 JOIN "Courses" existing_course ON existing_course."CourseID"=history."CourseID"
 WHERE history."StudentID"=$1 AND upper(btrim(existing_course."CourseCode"))='OJT202'
 AND COALESCE(period."ParentPeriodID",period."AcademicPeriodID")=$5 AND history."Status"='IN_PROGRESS')
 AND NOT (SELECT ${latestOjt202PassedSql('s')} FROM "Students" s WHERE s."StudentID"=$1)
 ON CONFLICT ("StudentID","CourseID","AcademicPeriodID","AttemptNumber") WHERE "AcademicPeriodID" IS NOT NULL DO NOTHING
 RETURNING "ResultID","AttemptNumber"`,[studentId,courseId,yearId,periodId,rootId,actorId,relative])).rows[0];

export const replayedEnrollment = async (c:PoolClient,studentId:number,periodId:number) => (await c.query(`SELECT history."ResultID" FROM "StudentCourseResults" history JOIN "Courses" existing_course USING ("CourseID")
 WHERE history."StudentID"=$1 AND upper(btrim(existing_course."CourseCode"))='OJT202'
 AND history."AcademicPeriodID"=$2 AND history."Status"='IN_PROGRESS'
 ORDER BY history."AttemptNumber" DESC LIMIT 1`,[studentId,periodId])).rows[0];
