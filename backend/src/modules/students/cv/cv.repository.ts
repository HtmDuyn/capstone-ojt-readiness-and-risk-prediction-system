import type { PoolClient } from 'pg';
import { recruitmentAccessSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';

export const cvMetadataSql=(alias:string)=>`jsonb_build_object('id',${alias}."CVFileID",'studentId',${alias}."StudentID",'fileName',${alias}."FileName",'mimeType',${alias}."MimeType",'size',octet_length(${alias}."Content"),'sha256',${alias}."Sha256",'uploadedAt',${alias}."UploadedAt")`;

export const currentCVSql=(student:string)=>`(SELECT ${cvMetadataSql('cv')} FROM "StudentCVFiles" cv WHERE cv."StudentID"=${student} ORDER BY cv."CVFileID" DESC LIMIT 1)`;

export async function currentCV(c:PoolClient,studentId:number) {
 return (await c.query(`SELECT ${currentCVSql('$1')} AS cv`,[studentId])).rows[0].cv;
}

export const lockActiveStudent = async (c: PoolClient, userId: number) => (await c.query(`SELECT s."StudentID" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" WHERE s."UserID"=$1 AND s."DeletedAt" IS NULL AND s."Status"='ACTIVE' AND u."Status"='ACTIVE' FOR UPDATE OF s`,[userId])).rows[0];

export const insertCV = async (c: PoolClient, studentId: number, fileName: string, content: Buffer, hash: string, userId: number) => c.query(`INSERT INTO "StudentCVFiles" ("StudentID","FileName","MimeType","Content","Sha256","UploadedBy") VALUES ($1,$2,'application/pdf',$3,$4,$5)`,[studentId,fileName,content,hash,userId]);

export const studentOwner = async (c: PoolClient, studentId: number) => (await c.query('SELECT "UserID" FROM "Students" WHERE "StudentID"=$1 AND "DeletedAt" IS NULL',[studentId])).rows[0];

export const coordinatorCanReadCV = async (c: PoolClient, studentId: number) => (await c.query(`SELECT 1 FROM (${recruitmentAccessSql}) derived_roster WHERE "StudentID"=$1`,[studentId])).rowCount;

export const cvFile = async (c: PoolClient, studentId: number, cvFileId?: number) => (await c.query(`SELECT "FileName","MimeType","Content" FROM "StudentCVFiles" WHERE "StudentID"=$1 AND ($2::int IS NULL OR "CVFileID"=$2) ORDER BY "CVFileID" DESC LIMIT 1`,[studentId,cvFileId??null])).rows[0];
