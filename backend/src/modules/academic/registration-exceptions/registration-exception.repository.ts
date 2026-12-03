import type { PoolClient } from 'pg';

export const registrationExceptionForUpdate = async (c:PoolClient,id:number,windowId:number) => (await c.query('SELECT * FROM "OJTRegistrationExceptions" WHERE "ExceptionID"=$1 AND "WindowID"=$2 FOR UPDATE',[id,windowId])).rows[0];

export const revokeRegistrationException = async (c:PoolClient,id:number,actor:number,reason:string) => (await c.query('UPDATE "OJTRegistrationExceptions" SET "RevokedAt"=now(),"RevokedBy"=$2,"RevocationReason"=$3 WHERE "ExceptionID"=$1 RETURNING *',[id,actor,reason])).rows[0];

export const activeRegistrationException = async (c:PoolClient,semesterId:number,studentId:number,relative:number):Promise<boolean> => Boolean((await c.query('SELECT 1 FROM "OJTRegistrationExceptions" e JOIN "OJTRegistrationWindows" rw ON rw."WindowID"=e."WindowID" WHERE rw."OJTSemesterID"=$1 AND e."StudentID"=$2 AND e."RelativeSemester"=$3 AND e."RevokedAt" IS NULL AND e."ExpiresAt">clock_timestamp()',[semesterId,studentId,relative])).rowCount);
