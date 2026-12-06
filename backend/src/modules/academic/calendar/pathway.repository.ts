import { studentProgramSemesterSql } from '../../students/profiles/student-semester.sql';
import type { PoolClient } from 'pg';
import { academicPeriodStatusSql } from './period-status';

export const actualPeriod = async (c:PoolClient,id:number) => (await c.query(`SELECT p.*, ${academicPeriodStatusSql('p')} AS "CalendarStatus" FROM "AcademicPeriods" p WHERE p."AcademicPeriodID"=$1`,[id])).rows[0];

export const relativeSemester = async (c:PoolClient,studentId:number,targetId:number) => (await c.query(`SELECT ${studentProgramSemesterSql('$1','$2')} AS stage`,[studentId,targetId])).rows[0]?.stage;

export const ojtSemesterPeriod = async (c:PoolClient,id:number) => (await c.query('SELECT "AcademicPeriodID" FROM "OJTSemesters" WHERE "OJTSemesterID"=$1',[id])).rows[0];

export const ojtSemester = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "OJTSemesters" WHERE "OJTSemesterID"=$1',[id])).rows[0];
