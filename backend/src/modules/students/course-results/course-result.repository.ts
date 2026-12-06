import { courseProgramSemesterSql } from '../profiles/student-semester.sql';
import type { PoolClient } from 'pg';

export const resultSelect = `SELECT r."ResultID" AS id,r."StudentID" AS "studentId",r."CourseID" AS "courseId",c."CourseCode" AS "courseCode",c."CourseName" AS "courseName",r."AcademicPeriodID" AS "academicPeriodId",p."PeriodCode" AS "periodCode",p."Name" AS "periodName",p."Kind" AS "periodKind",p."StartDate" AS "periodStartDate",p."EndDate" AS "periodEndDate",r."AcademicYearID" AS "academicYearId",${courseProgramSemesterSql('r."StudentID"','r."CourseID"')} AS "semesterTaken",r."AttemptNumber" AS "attemptNumber",r."Score"::float8 AS score,r."GradePoints"::float8 AS "gradePoints",r."Grade" AS grade,r."Status" AS status,r."SourceReference" AS "sourceReference",r."OJTResultID" AS "ojtResultId",r."RecordedBy" AS "recordedBy",r."CreatedAt" AS "createdAt",r."UpdatedAt" AS "updatedAt" FROM "StudentCourseResults" r JOIN "Courses" c ON c."CourseID"=r."CourseID" LEFT JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=r."AcademicPeriodID"`;

export const academicPeriod = async (c:PoolClient,id:number) => (await c.query(`SELECT p.*,COALESCE(parent."StartDate",p."StartDate") AS "SemesterStart" FROM "AcademicPeriods" p LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=p."ParentPeriodID" WHERE p."AcademicPeriodID"=$1`,[id])).rows[0];

export const curriculumStage = async (c:PoolClient,studentId:number,courseId:number) => (await c.query(`SELECT ${courseProgramSemesterSql('$1','$2')} AS stage`,[studentId,courseId])).rows[0]?.stage;

export const lockedCourseResult = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "StudentCourseResults" WHERE "ResultID"=$1 FOR UPDATE',[id])).rows[0];

export const updateCourseResult = async (c:PoolClient,args:unknown[]) => (await c.query(`UPDATE "StudentCourseResults" SET "CourseID"=$2,"AcademicPeriodID"=$3,"AttemptNumber"=$4,"Score"=$5,"Grade"=$6,"GradePoints"=$7,"Status"=$8,"SourceReference"=$9,"AcademicYearID"=$10,"SemesterTaken"=$11,"RecordedBy"=$12,"UpdatedAt"=now() WHERE "ResultID"=$1 RETURNING *`,args)).rows[0];

export const courseResultById = async (c:PoolClient,id:number) => (await c.query(`${resultSelect} WHERE r."ResultID"=$1`,[id])).rows[0];
