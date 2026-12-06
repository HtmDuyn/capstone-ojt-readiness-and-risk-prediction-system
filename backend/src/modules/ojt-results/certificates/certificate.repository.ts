import type { PoolClient } from 'pg';
import type { UploadedFile } from '../../../shared/upload.types';

const published = `EXISTS (SELECT 1 FROM "InternshipEvaluations" ev JOIN "Notifications" n
  ON n."RelatedEntityType"='OJT_RESULT_PUBLISHED' AND n."RelatedEntityID"=ev."EvaluationID" AND n."UserID"=s."UserID"
  WHERE ev."AssignmentID"=a."AssignmentID" AND ev."Status"='SUBMITTED' AND ev."OverallScore" IS NOT NULL)`;

const metadata = `cert."CertificateID" AS id,cert."AssignmentID" AS "assignmentId",cert."FileName" AS "fileName",
  cert."MimeType" AS "mimeType",octet_length(cert."Content") AS size,cert."UploadedAt" AS "uploadedAt",
  cert."UploadedRole" AS "uploadedRole",cert."Sha256" AS sha256`;

const context = `FROM "OjtCompletionCertificates" cert
  JOIN "InternshipAssignments" a ON a."AssignmentID"=cert."AssignmentID"
  JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
  JOIN "Students" s ON s."StudentID"=a."StudentID"
  JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID"
  JOIN "OJTSemesters" term ON term."OJTSemesterID"=co."OJTSemesterID"`;

export const findCertificateAssignment = async (client: PoolClient, assignmentId: number, write: boolean) =>
  (await client.query(`SELECT a."EnterpriseID",a."Status",s."UserID",${published} AS published
    FROM "InternshipAssignments" a JOIN "Students" s ON s."StudentID"=a."StudentID"
    WHERE a."AssignmentID"=$1 AND s."DeletedAt" IS NULL ${write ? 'FOR UPDATE OF a' : ''}`, [assignmentId])).rows[0];

export const findAssignmentCertificate = async (client: PoolClient, assignmentId: number) =>
  (await client.query(`SELECT ${metadata} ${context} WHERE cert."AssignmentID"=$1`, [assignmentId])).rows[0] ?? null;

export const saveCertificate = (client: PoolClient, assignmentId: number, file: UploadedFile, hash: string, actor: { userId: number; roleCode: string }) =>
  client.query(`INSERT INTO "OjtCompletionCertificates" ("AssignmentID","FileName","MimeType","Content","Sha256","UploadedBy","UploadedRole")
    VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT ("AssignmentID") DO UPDATE SET
    "FileName"=EXCLUDED."FileName","MimeType"=EXCLUDED."MimeType","Content"=EXCLUDED."Content",
    "Sha256"=EXCLUDED."Sha256","UploadedBy"=EXCLUDED."UploadedBy","UploadedRole"=EXCLUDED."UploadedRole","UploadedAt"=clock_timestamp()`,
    [assignmentId, file.fileName, file.mimeType, file.content, hash, actor.userId, actor.roleCode]);

export const findCertificateAssignmentId = async (client: PoolClient, certificateId: number) =>
  (await client.query<{ AssignmentID: number }>('SELECT "AssignmentID" FROM "OjtCompletionCertificates" WHERE "CertificateID"=$1', [certificateId])).rows[0]?.AssignmentID;

export const findCertificateFile = async (client: PoolClient, certificateId: number) =>
  (await client.query('SELECT "FileName","MimeType","Content" FROM "OjtCompletionCertificates" WHERE "CertificateID"=$1', [certificateId])).rows[0];

export const findStudentCertificates = async (client: PoolClient, userId: number, semesterId: number) =>
  (await client.query(`SELECT ${metadata},e."Name" AS "enterpriseName",term."SemesterCode" AS "semesterCode",term."Name" AS "semesterName"
    ${context} WHERE s."UserID"=$1 AND co."OJTSemesterID"=$2 AND s."DeletedAt" IS NULL
      AND UPPER(a."Status") IN ('ASSIGNED','ACTIVE','IN_PROGRESS','COMPLETED') AND ${published}
    ORDER BY cert."UploadedAt" DESC,cert."CertificateID" DESC`, [userId, semesterId])).rows;
