import type { PoolClient } from 'pg';
import { courseProgramSemesterSql } from '../profiles/student-semester.sql';
import { refreshStudentSemesters } from '../profiles/student-semester.repository';

export const cohortByCode = async (c:PoolClient,code:string) => (await c.query('SELECT "CohortID" FROM "Cohorts" WHERE upper("CohortCode")=$1',[code])).rows[0];

export const cohortEntryPeriod = async (c:PoolClient,entryId:number|null,code:string) => (await c.query(`SELECT "AcademicPeriodID" AS id,"StartDate" AS "startDate" FROM "AcademicPeriods"
 WHERE "Kind"='SEMESTER' AND "AcademicPeriodID"=COALESCE($1::int,(SELECT "AcademicPeriodID" FROM "AcademicPeriods" WHERE "PeriodCode"=$2))`,[entryId,code])).rows[0];

export const cohortPeriods = async (c:PoolClient,start:Date) => (await c.query(`SELECT "AcademicPeriodID" AS id FROM "AcademicPeriods" WHERE "Kind"='SEMESTER' AND "StartDate">=$1 ORDER BY "StartDate","AcademicPeriodID" LIMIT 10`,[start])).rows;

export const createCohort = async (c:PoolClient,code:string,year:number) => (await c.query(`INSERT INTO "Cohorts" ("CohortCode","Name","EnrollmentYear","Status") VALUES ($1,$1,$2,'ACTIVE') RETURNING "CohortID"`,[code,year])).rows[0];

export const createCohortGroups = (c:PoolClient,id:number,entryId:number) => c.query(`INSERT INTO "CohortGroups" ("CohortID","GroupCode","EntryAcademicPeriodID") SELECT $1,group_code,$2 FROM unnest(ARRAY['A','B','C','D']) AS group_code`,[id,entryId]);

export const createCohortPlan = (c:PoolClient,id:number,periodIds:number[]) => c.query(`INSERT INTO "CohortCurriculumPeriods" ("CohortID","GroupCode","CurriculumSemester","AcademicPeriodID")
 SELECT $1,group_code,period.ordinality-1,period.id FROM unnest(ARRAY['A','B','C','D']) AS group_code
 CROSS JOIN unnest($2::int[]) WITH ORDINALITY AS period(id,ordinality)`,[id,periodIds]);

export const lockedImportStudent = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "Students" WHERE "StudentID"=$1 AND "DeletedAt" IS NULL FOR UPDATE',[id])).rows[0];

export const existingPlacement = async (c:PoolClient,id:number) => (await c.query('SELECT "CohortID","GroupCode","EntryAcademicPeriodID","CurrentAcademicPeriodID" FROM "StudentAcademicPlacements" WHERE "StudentID"=$1',[id])).rows[0];

export const currentSemester = async (c:PoolClient) => (await c.query(`SELECT "AcademicPeriodID" FROM "AcademicPeriods" WHERE "Kind"='SEMESTER' AND "Status" NOT IN ('CLOSED','ARCHIVED')
 AND "StartDate"<=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
 AND "EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
 ORDER BY "StartDate" DESC,"AcademicPeriodID" DESC LIMIT 1`)).rows[0];

export const entryLaterThanCurrent = async (c:PoolClient,entryId:number,currentId:number) => (await c.query(`SELECT entry."StartDate">current_period."StartDate" AS later
 FROM "AcademicPeriods" entry CROSS JOIN "AcademicPeriods" current_period
 WHERE entry."AcademicPeriodID"=$1 AND current_period."AcademicPeriodID"=$2`,[entryId,currentId])).rows[0]?.later;

export const updateUserPhone = (c:PoolClient,userId:number,phone:string|null) => c.query('UPDATE "Users" SET "Phone"=$2,"UpdatedAt"=now() WHERE "UserID"=$1',[userId,phone]);

export const updateStudentStatus = (c:PoolClient,id:number,status:string) => c.query('UPDATE "Students" SET "Status"=$2 WHERE "StudentID"=$1',[id,status]);

export const coursesByCode = async (c:PoolClient,codes:string[],studentId:number) => (await c.query(`SELECT course."CourseID",upper(btrim(course."CourseCode")) AS "CourseCode",${courseProgramSemesterSql('$2','course."CourseID"')} AS "SemesterTaken" FROM "Courses" course WHERE upper(btrim(course."CourseCode"))=ANY($1::text[])`,[codes,studentId])).rows;

export const periodsById = async (c:PoolClient,ids:number[]) => (await c.query('SELECT "AcademicPeriodID","AcademicYearID" FROM "AcademicPeriods" WHERE "AcademicPeriodID"=ANY($1::int[])',[ids])).rows;

export const existingResults = async (c:PoolClient,studentId:number,courseIds:number[],attempts:number[]) => (await c.query(`SELECT * FROM "StudentCourseResults" WHERE "StudentID"=$1 AND "CourseID"=ANY($2::int[]) AND "AttemptNumber"=ANY($3::int[])`,[studentId,courseIds,attempts])).rows;

export const updateImportedResult = async (c:PoolClient,args:unknown[]) => (await c.query(`UPDATE "StudentCourseResults" SET "AcademicPeriodID"=$2,"AcademicYearID"=$3,"SemesterTaken"=$10,"Status"=$4,"Score"=$5,"GradePoints"=$6,"Grade"=$7,"SourceReference"=$8,"RecordedBy"=$9,"UpdatedAt"=now() WHERE "ResultID"=$1 RETURNING *`,args)).rows[0];

export const insertImportedResults = async (c:PoolClient,args:unknown[]) => Number((await c.query(`WITH inserted AS (
 INSERT INTO "StudentCourseResults" ("StudentID","CourseID","AcademicPeriodID","AttemptNumber","Status","Score","GradePoints","Grade","SourceReference","AcademicYearID","SemesterTaken","RecordedBy")
 SELECT $1,item."CourseID",item."AcademicPeriodID",item."AttemptNumber",item."Status",item."Score",item."GradePoints",item."Grade",item."SourceReference",item."AcademicYearID",item."SemesterTaken",$12
 FROM unnest($2::int[],$3::int[],$4::int[],$5::text[],$6::numeric[],$7::numeric[],$8::text[],$9::text[],$10::int[],$11::int[])
 AS item("CourseID","AcademicPeriodID","AttemptNumber","Status","Score","GradePoints","Grade","SourceReference","AcademicYearID","SemesterTaken") RETURNING *
 ),logged AS (INSERT INTO "AuditLogs" ("UserID","Action","EntityType","EntityID","Detail")
 SELECT $12,'IMPORT_RESULT','StudentCourseResults',inserted."ResultID",jsonb_build_object('before',NULL,'after',to_jsonb(inserted),'reason',NULL)
 FROM inserted RETURNING "EntityID") SELECT count(*)::int AS count FROM logged`,args)).rows[0].count);

// Placement is assigned before results are inserted, so refresh the persisted value afterwards.
export async function refreshImportedSemester(c:PoolClient,studentId:number) {
 await refreshStudentSemesters(c,[studentId]);
 return (await c.query<{currentSemester:number|null;actualSemester:number|null}>(`SELECT student."CurrentSemester" AS "currentSemester",placement."ActualSemester" AS "actualSemester"
 FROM "Students" student LEFT JOIN "StudentAcademicPlacements" placement USING("StudentID") WHERE student."StudentID"=$1`,[studentId])).rows[0];
}
