import type { PoolClient } from 'pg';
import { courseProgramSemesterSql,currentProgramSemesterSql,transcriptSemesterSql } from './student-semester.sql';

// Called explicitly by backend write flows, within their existing transaction.
export async function refreshStudentSemesters(client:PoolClient,studentIds?:number[]) {
 if(studentIds?.length===0)return;
 const args=studentIds?[studentIds]:[];
 const scope=(alias:string)=>studentIds?` AND ${alias}."StudentID"=ANY($1::int[])`:'';
 await client.query(`UPDATE "StudentCourseResults" result
   SET "SemesterTaken"=${courseProgramSemesterSql('result."StudentID"','result."CourseID"')}
   WHERE result."SemesterTaken" IS DISTINCT FROM ${courseProgramSemesterSql('result."StudentID"','result."CourseID"')}${scope('result')}`,args);
 await client.query(`WITH calculated AS (
   SELECT student."StudentID",${currentProgramSemesterSql('placement')} AS semester
   FROM "Students" student LEFT JOIN "StudentAcademicPlacements" placement USING("StudentID")
   WHERE true${scope('student')}
 ) UPDATE "Students" student SET "CurrentSemester"=calculated.semester FROM calculated
 WHERE calculated."StudentID"=student."StudentID" AND student."CurrentSemester" IS DISTINCT FROM calculated.semester`,args);
 await client.query(`UPDATE "StudentAcademicPlacements" placement
   SET "ActualSemester"=${transcriptSemesterSql('placement."StudentID"')}
   WHERE placement."ActualSemester" IS DISTINCT FROM ${transcriptSemesterSql('placement."StudentID"')}${scope('placement')}`,args);
}

export async function refreshProgramStudentSemesters(client:PoolClient,programId:number) {
 const {rows}=await client.query<{id:number}>('SELECT "StudentID" AS id FROM "Students" WHERE "ProgramID"=$1',[programId]);
 await refreshStudentSemesters(client,rows.map(row=>row.id));
}
