import type { PoolClient } from 'pg';

export const assessmentForUpdate = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1 FOR UPDATE',[id])).rows[0];

export const saveAssessment = async (c:PoolClient,id:number,w:Record<string,any>,reason:string,actor:number) => (await c.query(`INSERT INTO "OJTAssessmentWindows" ("OJTSemesterID","BlockPeriodID","OpensAt","ClosesAt","Reason","ConfiguredBy") VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT ("OJTSemesterID") DO UPDATE SET "BlockPeriodID"=EXCLUDED."BlockPeriodID","OpensAt"=EXCLUDED."OpensAt","ClosesAt"=EXCLUDED."ClosesAt","Reason"=EXCLUDED."Reason","ConfiguredBy"=EXCLUDED."ConfiguredBy","ConfiguredAt"=now() RETURNING *`,[id,w.BlockPeriodID,w.OpensAt,w.ClosesAt,reason,actor])).rows[0];

export const setAssessmentPathway = async (c:PoolClient,id:number,periodId:number,semester:number) => c.query('UPDATE "OJTAssessmentWindows" SET "AssessmentAcademicPeriodID"=$2,"RequiredRelativeSemester"=$3 WHERE "OJTSemesterID"=$1',[id,periodId,semester]);

export const databaseNow = async (c:PoolClient):Promise<Date> => (await c.query('SELECT clock_timestamp() AS now')).rows[0].now;

export const changeAssessment = async (c:PoolClient,id:number,status:string,actor:number,reason:string,reopening:boolean,closesAt:string|Date) => (await c.query(`UPDATE "OJTAssessmentWindows" SET "Status"=$2,${status==='OPEN'?'"ResultsFinalizedBy"=$3,"ResultsFinalizedAt"=clock_timestamp(),"ClosedBy"=NULL,"ClosedAt"=NULL':'"ClosedBy"=$3,"ClosedAt"=now()'},"Reason"=$4,"Revision"="Revision"+$5,"ClosesAt"=$6 WHERE "OJTSemesterID"=$1 RETURNING *`,[id,status,actor,reason,reopening?1:0,closesAt])).rows[0];
