import type { PoolClient } from 'pg';

export const assessmentWindowCount = async (c:PoolClient,id:number|null) => (await c.query('SELECT count(*)::int n FROM "OJTAssessmentWindows" WHERE ($1::int IS NULL OR "OJTSemesterID"=$1)',[id])).rows[0].n;

export const assessmentWindowPage = async (c:PoolClient,id:number|null,limit:number,offset:number) => (await c.query('SELECT * FROM "OJTAssessmentWindows" WHERE ($1::int IS NULL OR "OJTSemesterID"=$1) ORDER BY "OJTSemesterID" DESC LIMIT $2 OFFSET $3',[id,limit,offset])).rows;

export const assessmentWindowExists = async (c:PoolClient,id:number) => (await c.query('SELECT 1 FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1',[id])).rowCount;

export const assessmentWindow = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1',[id])).rows[0];
