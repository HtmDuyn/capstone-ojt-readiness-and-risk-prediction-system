import type { PoolClient } from 'pg';

export const lockStudent = (c:PoolClient,id:number) => c.query('SELECT "StudentID" FROM "Students" WHERE "StudentID"=$1 FOR UPDATE',[id]);

export const latestAnalysis = async (c:PoolClient,studentId:number,cvId:number,version:string,model:string|null) => (await c.query('SELECT * FROM "StudentCVExtractions" WHERE "StudentID"=$1 AND "CVFileID"=$2 AND "SchemaVersion"=$3 AND ($4::text IS NULL OR "Model"=$4) ORDER BY "AnalysisID" DESC LIMIT 1',[studentId,cvId,version,model])).rows[0]??null;

export const programIdentity = async (c:PoolClient,id:number) => (await c.query('SELECT t."ProgramCode",s."SpecializationName" FROM "TrainingPrograms" t LEFT JOIN "Specializations" s ON s."SpecializationID"=t."SpecializationID" WHERE t."ProgramID"=$1',[id])).rows[0];

export const lockedAnalysisForFile = async (c:PoolClient,cvId:number,version:string,model:string) => (await c.query('SELECT * FROM "StudentCVExtractions" WHERE "CVFileID"=$1 AND "SchemaVersion"=$2 AND "Model"=$3 FOR UPDATE',[cvId,version,model])).rows[0];

export const claimAnalysis = async (c:PoolClient,studentId:number,cvId:number,hash:string,version:string,model:string,token:string) => (await c.query(`INSERT INTO "StudentCVExtractions" ("StudentID","CVFileID","FileHash","SchemaVersion","Model","Status","RequestToken")
 VALUES ($1,$2,$3,$4,$5,'PROCESSING',$6) ON CONFLICT ("CVFileID","SchemaVersion","Model") DO UPDATE
 SET "Status"='PROCESSING',"RequestToken"=EXCLUDED."RequestToken","StartedAt"=now(),"UpdatedAt"=now(),"ConsentAt"=now(),
  "Revision"="StudentCVExtractions"."Revision"+1,"Failure"=NULL,"ConfirmedAt"=NULL,"Profile"=NULL,"ExtractedProfile"=NULL RETURNING *`,
 [studentId,cvId,hash,version,model,token])).rows[0];

export const cvContent = async (c:PoolClient,cvId:number,studentId:number):Promise<Buffer> => (await c.query('SELECT "Content" FROM "StudentCVFiles" WHERE "CVFileID"=$1 AND "StudentID"=$2',[cvId,studentId])).rows[0].Content;

export const finishAnalysis = async (c:PoolClient,cvId:number,token:string,status:string,profile:unknown,failure:unknown) => (await c.query(`UPDATE "StudentCVExtractions" SET "Status"=$3,"ExtractedProfile"=$4,"Profile"=$4,"Failure"=$5,"UpdatedAt"=now(),"Revision"="Revision"+1
 WHERE "CVFileID"=$1 AND "RequestToken"=$2 AND "Status"='PROCESSING' RETURNING *`,
 [cvId,token,status,profile?JSON.stringify(profile):null,failure?JSON.stringify(failure):null])).rows[0];

export const lockedAnalysis = async (c:PoolClient,id:number,studentId:number) => (await c.query('SELECT * FROM "StudentCVExtractions" WHERE "AnalysisID"=$1 AND "StudentID"=$2 FOR UPDATE',[id,studentId])).rows[0];

export const latestAnalysisId = async (c:PoolClient,cvId:number,studentId:number,version:string,model:string|null) => (await c.query('SELECT max("AnalysisID") AS id FROM "StudentCVExtractions" WHERE "CVFileID"=$1 AND "StudentID"=$2 AND "SchemaVersion"=$3 AND ($4::text IS NULL OR "Model"=$4)',[cvId,studentId,version,model])).rows[0].id;

export const saveProfile = async (c:PoolClient,id:number,profile:unknown,confirm:boolean) => (await c.query(`UPDATE "StudentCVExtractions" SET "Profile"=$2,"Status"=$3,"Revision"="Revision"+1,
 "ConfirmedAt"=CASE WHEN $4 THEN now() ELSE NULL END,"UpdatedAt"=now() WHERE "AnalysisID"=$1 RETURNING *`,[id,JSON.stringify(profile),confirm?'CONFIRMED':'NEEDS_REVIEW',confirm])).rows[0];
