import type { PoolClient } from 'pg';
import { transaction } from '../../../database/transaction';

export async function withRetakeSnapshotTransaction<T>(work:(c:PoolClient)=>Promise<T>) {
 return transaction(work, undefined, { isolation: 'READ COMMITTED', advisoryLock: 'retake-class-proposal-snapshots' });
}

export const planningPeriod = async (c:PoolClient,id:number,preview:boolean) => (await c.query(`SELECT period.*,
 to_char(period."StartDate",'YYYY-MM-DD') AS "CalendarStart",to_char(period."EndDate",'YYYY-MM-DD') AS "CalendarEnd",
 to_char(parent."StartDate",'YYYY-MM-DD') AS "ParentCalendarStart",to_char(parent."EndDate",'YYYY-MM-DD') AS "ParentCalendarEnd",
 to_char(period."Block10StartDate",'YYYY-MM-DD') AS "StoredBlock10Start",to_char(period."Block10EndDate",'YYYY-MM-DD') AS "StoredBlock10End",
 to_char(year."StartDate",'YYYY-MM-DD') AS "YearStart",to_char(year."EndDate",'YYYY-MM-DD') AS "YearEnd",
 (SELECT to_char(next."StartDate",'YYYY-MM-DD') FROM "AcademicPeriods" next
  WHERE next."Kind"='SEMESTER' AND next."StartDate">period."StartDate" ORDER BY next."StartDate" LIMIT 1) AS "NextSemesterStart",
 to_jsonb(parent) AS "ParentSemester"
 FROM "AcademicPeriods" period LEFT JOIN "AcademicYears" year ON year."AcademicYearID"=period."AcademicYearID"
 LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=CASE WHEN $2::boolean THEN period."AcademicPeriodID" ELSE period."ParentPeriodID" END
 WHERE period."AcademicPeriodID"=$1`,[id,preview])).rows[0];

export const courseExists = async (c:PoolClient,id:number) => (await c.query('SELECT 1 FROM "Courses" WHERE "CourseID"=$1',[id])).rowCount;

export const currentSnapshot = async (c:PoolClient,periodId:number,majorId:number|null) => (await c.query(`SELECT snapshot.*,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('courseId',row."CourseID",'courseCode',course."CourseCode",'courseName',course."CourseName",
  'demandStudentCount',row."DemandStudentCount",'proposedClassCount',row."ProposedClassCount")
  ORDER BY row."ProposedClassCount" DESC,row."DemandStudentCount" DESC,course."CourseCode")
  FROM "RetakeClassProposalSnapshotCourses" row JOIN "Courses" course ON course."CourseID"=row."CourseID"
  WHERE row."SnapshotID"=snapshot."SnapshotID"),'[]'::jsonb) AS items
 FROM "RetakeClassProposalSnapshots" snapshot
 WHERE snapshot."AcademicPeriodID"=$1 AND snapshot."SpecializationID" IS NOT DISTINCT FROM $2 AND snapshot."Status"='CURRENT'
 ORDER BY snapshot."ComputedAt" DESC,snapshot."SnapshotID" DESC LIMIT 1`,[periodId,majorId])).rows[0];

export const latestSemesterId = async (c:PoolClient) => (await c.query('SELECT "OJTSemesterID" FROM "OJTSemesters" ORDER BY "OJTSemesterID" DESC LIMIT 1')).rows[0]?.OJTSemesterID;

export const createSnapshot = async (c:PoolClient,periodId:number,majorId:number|null,fingerprint:string,excluded:number,unresolved:number,computedAt:Date) => (await c.query(`INSERT INTO "RetakeClassProposalSnapshots"
 ("AcademicPeriodID","SpecializationID","SourceFingerprint","ExcludedStudentCount","UnresolvedAlternativeStudentCount","ComputedAt")
 VALUES ($1,$2,$3,$4,$5,$6) RETURNING "SnapshotID"`,[periodId,majorId,fingerprint,excluded,unresolved,computedAt])).rows[0];

export const createSnapshotCourses = (c:PoolClient,id:number,items:{courseId:number;demandStudentCount:number;proposedClassCount:number}[]) => c.query(`INSERT INTO "RetakeClassProposalSnapshotCourses"
 ("SnapshotID","CourseID","DemandStudentCount","ProposedClassCount")
 SELECT $1,course_id,demand_count,class_count FROM unnest($2::int[],$3::int[],$4::int[]) AS courses(course_id,demand_count,class_count)`,
 [id,items.map(item=>item.courseId),items.map(item=>item.demandStudentCount),items.map(item=>item.proposedClassCount)]);
