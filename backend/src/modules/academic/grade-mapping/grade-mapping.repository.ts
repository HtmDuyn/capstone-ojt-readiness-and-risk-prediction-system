import type { PoolClient } from 'pg';

export const mappingProgram = async (c:PoolClient,id:number) => (await c.query(`SELECT to_jsonb(p)->>'Status' AS "Status",g."GpaScale" FROM "TrainingPrograms" p LEFT JOIN "AcademicGradingPolicies" g ON g."ProgramID"=p."ProgramID" WHERE p."ProgramID"=$1`,[id])).rows[0];

export const mappedOjt202Course = async (c:PoolClient,programId:number,courseId:number):Promise<boolean> => Boolean((await c.query(`SELECT 1 FROM "ProgramCourses" pc JOIN "Courses" course USING("CourseID") WHERE pc."ProgramID"=$1 AND pc."CourseID"=$2 AND pc."EntryKind"='COURSE' AND pc."RecommendedSemester"=6 AND upper(course."CourseCode")='OJT202'`,[programId,courseId])).rowCount);

export const gradeMappingForUpdate = async (c:PoolClient,programId:number,semesterId:number) => (await c.query('SELECT * FROM "ProgramOJTGradeMappings" WHERE "ProgramID"=$1 AND "OJTSemesterID"=$2 FOR UPDATE',[programId,semesterId])).rows[0];

export const mappingUsed = async (c:PoolClient,id:number):Promise<boolean> => Boolean((await c.query('SELECT 1 FROM "OJTResults" WHERE "GradeMappingID"=$1',[id])).rowCount);

export const saveGradeMapping = async (c:PoolClient,programId:number,semesterId:number,courseId:number,periodId:number,bands:unknown,reason:string,actor:number) => (await c.query(`INSERT INTO "ProgramOJTGradeMappings" ("ProgramID","OJTSemesterID","CourseID","AcademicPeriodID","GradeBands","Reason","ConfirmedBy") VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT ("ProgramID","OJTSemesterID") DO UPDATE SET "CourseID"=EXCLUDED."CourseID","AcademicPeriodID"=EXCLUDED."AcademicPeriodID","GradeBands"=EXCLUDED."GradeBands","Reason"=EXCLUDED."Reason","ConfirmedBy"=EXCLUDED."ConfirmedBy","ConfirmedAt"=now() RETURNING *`,[programId,semesterId,courseId,periodId,JSON.stringify(bands),reason,actor])).rows[0];
