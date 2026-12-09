import type { PoolClient } from 'pg';
import { query } from "../../config/database";

import type {
  AuthUserRecord,
} from "./auth.types";

const selectUser = `
  SELECT
    u."UserID" AS id,
    u."Username" AS username,
    u."Email" AS email,
    u."Phone" AS phone,
    u."CreatedAt" AS created_at,
    u."UpdatedAt" AS updated_at,
    u."LastLoginAt" AS last_login_at,
    u."FullName" AS full_name,
    u."Status" AS status,
    u."PasswordHash" AS password_hash,
    u."MustChangePassword" AS must_change_password,
    u."TemporaryPasswordExpiresAt" AS temporary_password_expires_at,
    u."AuthVersion" AS auth_version,
    r."RoleCode" AS role_code,
    r."RoleName" AS role_name,
    (SELECT s."StudentID" FROM "Students" s WHERE s."UserID"=u."UserID" AND s."DeletedAt" IS NULL) AS "studentId",
    membership."EnterpriseID" AS "enterpriseId",
    (e."EnterpriseID" IS NOT NULL) AS "enterpriseActive"
  FROM "Users" u
  LEFT JOIN "Roles" r
    ON r."RoleID" = u."RoleID"
  LEFT JOIN LATERAL (
    SELECT eu."EnterpriseID" FROM "EnterpriseUsers" eu
    WHERE eu."UserID" = u."UserID"
    ORDER BY eu."EnterpriseID" LIMIT 1
  ) membership ON TRUE
  LEFT JOIN "Enterprises" e
    ON e."EnterpriseID" = membership."EnterpriseID"
    AND e."Status" = 'ACTIVE' AND e."DeletedAt" IS NULL
`;

export const findByEmail = async (
  email: string,
): Promise<AuthUserRecord | null> => {
  const result =
    await query<AuthUserRecord>(
      `
        ${selectUser}
        WHERE LOWER(u."Email") = LOWER($1)
        LIMIT 1;
      `,
      [email],
    );

  return result.rows[0] ?? null;
};

export const findById = async (
  id: number,
): Promise<AuthUserRecord | null> => {
  const result =
    await query<AuthUserRecord>(
      `
        ${selectUser}
        WHERE u."UserID" = $1
        LIMIT 1;
      `,
      [id],
    );

  return result.rows[0] ?? null;
};

export const replacePassword = (client: PoolClient, userId: number, hash: string, previousHash: string) =>
  client.query(`WITH changed AS (UPDATE "Users" SET "PasswordHash"=$2,"MustChangePassword"=false,
    "TemporaryPasswordExpiresAt"=NULL,"PasswordChangedAt"=now(),"UpdatedAt"=now(),"AuthVersion"="AuthVersion"+1
    WHERE "UserID"=$1 AND "PasswordHash"=$3 AND "Status"='ACTIVE'
    AND (NOT "MustChangePassword" OR "TemporaryPasswordExpiresAt">now()) RETURNING "UserID"),
    cancelled AS (UPDATE "EmailOutbox" SET "Status"='CANCELLED',"EncryptedPayload"=NULL,"LeaseUntil"=NULL
      WHERE "UserID" IN (SELECT "UserID" FROM changed) AND "Status"<>'SENT')
    SELECT "UserID" FROM changed`, [userId, hash, previousHash]);

export const lockResetAccount = (client:PoolClient, params:any[]) => client.query(`SELECT "UserID", "Email", "FullName", "Status", "AuthVersion"
      FROM "Users" WHERE "UserID"=$1 FOR UPDATE`, params);

export const findRecentResetRequest = (client:PoolClient, params:any[]) => client.query(`SELECT "CreatedAt">clock_timestamp()-interval '60 seconds' AS recent
      FROM "PasswordResetCodes" WHERE "UserID"=$1`, params);

export const saveAdminResetCode = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "PasswordResetCodes"
      ("UserID", "CodeDigest", "Recipient", "AuthVersion", "Attempts", "CreatedAt", "ExpiresAt")
      VALUES ($1,$2,$3,$4,0,clock_timestamp(),clock_timestamp()+interval '10 minutes')
      ON CONFLICT ("UserID") DO UPDATE SET "CodeDigest"=EXCLUDED."CodeDigest",
        "Recipient"=EXCLUDED."Recipient", "AuthVersion"=EXCLUDED."AuthVersion",
        "Attempts"=0, "CreatedAt"=EXCLUDED."CreatedAt", "ExpiresAt"=EXCLUDED."ExpiresAt"
      RETURNING "ExpiresAt"`, params);

export const cancelPriorResetEmail = (client:PoolClient, params:any[]) => client.query(`UPDATE "EmailOutbox" SET "Status"='CANCELLED', "EncryptedPayload"=NULL, "LeaseUntil"=NULL
      WHERE "UserID"=$1 AND "Status"<>'SENT' AND "Kind"='PASSWORD_RESET'`, params);

export const queueAdminResetEmail = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "EmailOutbox"
      ("UserID", "Recipient", "EncryptedPayload", "ExpiresAt", "Kind")
      VALUES ($1,$2,$3,$4,'PASSWORD_RESET') RETURNING "EmailID"`, params);

export async function findActiveAccountForReset(client:PoolClient,email:string) {
    const { rows: [account] } = await client.query<{ UserID: number; AuthVersion: number; Email: string }>(
      `SELECT "UserID", "AuthVersion", "Email" FROM "Users"
       WHERE lower("Email")=$1 AND "Status"='ACTIVE' FOR UPDATE`, [email]
    );
 return account;
}

export async function cancelResetEmails(client: PoolClient, userId: number, includeTemporaryPassword = false) {
  await client.query(`UPDATE "EmailOutbox"
    SET "Status"='CANCELLED', "EncryptedPayload"=NULL, "LeaseUntil"=NULL
    WHERE "UserID"=$1 AND "Status"<>'SENT'
      AND ("Kind"='PASSWORD_RESET' OR ($2 AND "Kind"='ACCOUNT'))`, [userId, includeTemporaryPassword]);
}


export const findActiveResetCode = (client:PoolClient, params:any[]) => client.query(`SELECT "Attempts", "AuthVersion", "Recipient",
      "ExpiresAt">clock_timestamp() AS active,
      "CreatedAt">clock_timestamp()-interval '60 seconds' AS recent
      FROM "PasswordResetCodes" WHERE "UserID"=$1`, params);

export const saveSelfResetCode = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "PasswordResetCodes"
      ("UserID", "CodeDigest", "Recipient", "AuthVersion", "Attempts", "CreatedAt", "ExpiresAt")
      VALUES ($1,$2,$3,$4,$5,clock_timestamp(),clock_timestamp()+interval '10 minutes')
      ON CONFLICT ("UserID") DO UPDATE SET "CodeDigest"=EXCLUDED."CodeDigest",
        "Recipient"=EXCLUDED."Recipient", "AuthVersion"=EXCLUDED."AuthVersion",
        "Attempts"=EXCLUDED."Attempts", "CreatedAt"=EXCLUDED."CreatedAt", "ExpiresAt"=EXCLUDED."ExpiresAt"
      RETURNING "ExpiresAt" AS "expiresAt"`, params);

export const queueSelfResetEmail = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "EmailOutbox" ("UserID", "Recipient", "EncryptedPayload", "ExpiresAt", "Kind")
      VALUES ($1,$2,$3,$4,'PASSWORD_RESET')`, params);

export const findValidResetDigest = (client:PoolClient, params:any[]) => client.query(`SELECT "CodeDigest"
      FROM "PasswordResetCodes" WHERE "UserID"=$1 AND "AuthVersion"=$2 AND "Recipient"=$3
      AND "ExpiresAt">clock_timestamp() AND "Attempts"<5`, params);

export const incrementResetAttempts = (client:PoolClient, params:any[]) => client.query('UPDATE "PasswordResetCodes" SET "Attempts"="Attempts"+1 WHERE "UserID"=$1', params);

export const saveNewPassword = (client:PoolClient, params:any[]) => client.query(`UPDATE "Users" SET "PasswordHash"=$2, "MustChangePassword"=false,
      "TemporaryPasswordExpiresAt"=NULL, "PasswordChangedAt"=now(), "UpdatedAt"=now(), "AuthVersion"="AuthVersion"+1
      WHERE "UserID"=$1`, params);

export const deleteUsedResetCode = (client:PoolClient, params:any[]) => client.query('DELETE FROM "PasswordResetCodes" WHERE "UserID"=$1', params);
