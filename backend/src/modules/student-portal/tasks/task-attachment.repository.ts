import type { PoolClient } from 'pg';

export const findTaskStudent = (client:PoolClient, params:any[]) => client.query(`SELECT a."StudentID" FROM "InternshipTasks" t
      JOIN "InternshipAssignments" a ON a."AssignmentID"=t."AssignmentID"
      WHERE t."TaskID"=$1 AND a."StudentID"=$2`, params);

export const findTaskOwnership = (client:PoolClient, params:any[]) => client.query(`SELECT a."StudentID",a."EnterpriseID" FROM "InternshipTasks" t
    JOIN "InternshipAssignments" a ON a."AssignmentID"=t."AssignmentID" WHERE t."TaskID"=$1`, params);

export const findTaskProgressUpdate = (client:PoolClient, params:any[]) => client.query('SELECT "TaskID","UpdatedByStudentID" FROM "TaskProgressUpdates" WHERE "UpdateID"=$1', params);

export const findTaskAttachment = (client:PoolClient, params:any[]) => client.query(`SELECT "AttachmentName" AS "FileName","AttachmentMimeType" AS "MimeType","AttachmentContent" AS "Content"
      FROM "TaskProgressUpdates" WHERE "UpdateID"=$1`, params);

export const taskAttachmentMetadata = (alias: string) => `CASE WHEN ${alias}."AttachmentContent" IS NULL THEN NULL ELSE jsonb_build_object(
  'fileName',${alias}."AttachmentName",'mimeType',${alias}."AttachmentMimeType",'size',octet_length(${alias}."AttachmentContent"),'sha256',${alias}."AttachmentSha256") END`;
