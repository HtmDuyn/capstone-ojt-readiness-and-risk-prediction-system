import { transaction } from '../../database/transaction';
import { enrichListRows } from '../list-context/list-context.repository';
import type { PoolClient } from "pg";
import {
  query,
} from "../../config/database";

import type {
  AccountListResult,
  AccountRecord,
} from "./account.types";

const selectAccount = `
  SELECT
    u."UserID" AS id,
    u."MustChangePassword" AS "mustChangePassword",
    u."Username" AS username,
    u."Email" AS email,
    u."Phone" AS phone,
    u."FullName" AS full_name,
    u."Status" AS status,
    u."RoleID" AS role_id,
    r."RoleCode" AS role_code,
    r."RoleName" AS role_name,
    u."CreatedAt" AS created_at,
    u."UpdatedAt" AS updated_at,
    u."LastLoginAt" AS last_login_at,
    (SELECT s."StudentID" FROM "Students" s WHERE s."UserID"=u."UserID" AND s."DeletedAt" IS NULL) AS "studentId",
    (SELECT eu."EnterpriseID" FROM "EnterpriseUsers" eu WHERE eu."UserID"=u."UserID" ORDER BY eu."EnterpriseID" LIMIT 1) AS "enterpriseId"

  FROM "Users" u

  INNER JOIN "Roles" r
    ON r."RoleID" = u."RoleID"
`;

export const findAccounts = async (search?:string,roleCode?:string,userId?:number): Promise<AccountListResult> => {
 const result=await query<{data:AccountRecord[];total:number}>(`WITH filtered AS (
  ${selectAccount}
  WHERE ($1::text IS NULL OR u."Username" ILIKE $1 OR u."Email" ILIKE $1 OR u."FullName" ILIKE $1)
    AND ($2::text IS NULL OR r."RoleCode"=$2)
    AND ($3::int IS NULL OR u."UserID"=$3)
 )
 SELECT (SELECT count(*)::int FROM filtered) AS total,COALESCE(jsonb_agg(to_jsonb(filtered) ORDER BY id) FILTER(WHERE id IS NOT NULL),'[]'::jsonb) AS data FROM filtered`,[search?'%'+search+'%':null,roleCode??null,userId??null]);
 return {...result.rows[0],data:await enrichListRows({query},result.rows[0].data)};
};

export const findAccountById = async (
  userId: number,
  client?: PoolClient,
): Promise<AccountRecord | null> => {
  const result =
    await (client ? client.query.bind(client) : query)<AccountRecord>(
      `
        ${selectAccount}

        WHERE
          u."UserID" = $1

        LIMIT 1;
      `,
      [userId],
    );

  return (
    result.rows[0] ??
    null
  );
};

export const existsByEmail = async (
  email: string,
  excludeUserId?: number,
): Promise<boolean> => {
  const result =
    await query(
      `
        SELECT 1
        FROM "Users"

        WHERE
          LOWER("Email") =
          LOWER($1)

          AND (
            $2::int IS NULL
            OR "UserID" <> $2
          )

        LIMIT 1;
      `,
      [
        email,
        excludeUserId ?? null,
      ],
    );

  return result.rowCount !== 0;
};

export const existsByUsername = async (
  username: string,
): Promise<boolean> => {
  const result =
    await query(
      `
        SELECT 1
        FROM "Users"

        WHERE
          LOWER("Username") =
          LOWER($1)

        LIMIT 1;
      `,
      [username],
    );

  return result.rowCount !== 0;
};

export const createAccount = async (
  username: string,
  passwordHash: string,
  email: string,
  fullName: string,
  phone: string | null,
  roleId: number,
  client?: PoolClient,
): Promise<AccountRecord> => {
  const result =
    await (client ? client.query.bind(client) : query)<{ id: number }>(
      `
        INSERT INTO "Users" (
          "Username",
          "PasswordHash",
          "Email",
          "Phone",
          "FullName",
          "RoleID",
          "Status"
        )

        VALUES (
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          'ACTIVE'
        )

        RETURNING
          "UserID" AS id;
      `,
      [
        username,
        passwordHash,
        email,
        phone,
        fullName,
        roleId,
      ],
    );

  const userId =
    result.rows[0]?.id;

  if (!userId) {
    throw new Error(
      "Unable to create account.",
    );
  }

  const account =
    await findAccountById(
      userId,
      client,
    );

  if (!account) {
    throw new Error(
      "Created account not found.",
    );
  }

  return account;
};

export const accountTransaction = async <T>(work: (client: PoolClient) => Promise<T>): Promise<T> => {
  return transaction(work, undefined, { unavailableError: () => new Error('Database is not configured.') });
};

export const nextStaffUsername = async (client: PoolClient): Promise<string> => {
  await client.query('SELECT pg_advisory_xact_lock($1,$2)', [2026, 1121]);
  const next = (await client.query<{ next: string }>(`SELECT (COALESCE(MAX(substring(lower("Username") from 7)::bigint),0)+1)::text AS next
    FROM "Users" WHERE lower("Username") ~ '^staff_[0-9]+$'`)).rows[0].next;
  return `staff_${next.padStart(6, '0')}`;
};

export const setTemporaryPasswordExpiry = (client: PoolClient, userId: number, expiresAt: Date) =>
  client.query(`UPDATE "Users" SET "MustChangePassword"=true,"TemporaryPasswordExpiresAt"=$2 WHERE "UserID"=$1`, [userId, expiresAt]);

export const lockAccount = (client: PoolClient, userId: number) =>
  client.query('SELECT "UserID" FROM "Users" WHERE "UserID"=$1 FOR UPDATE', [userId]);

export const findRoleCode = async (client: PoolClient, roleId: number) =>
  (await client.query<{ code: string }>('SELECT "RoleCode" AS code FROM "Roles" WHERE "RoleID"=$1', [roleId])).rows[0];

export const emailUsedByAnotherAccount = async (client: PoolClient, email: string, userId: number) =>
  Boolean((await client.query('SELECT 1 FROM "Users" WHERE LOWER("Email")=LOWER($1) AND "UserID"<>$2', [email, userId])).rowCount);

export const saveAccountFields = (client: PoolClient, userId: number, fields: {
  fullName: string; phone: string | null; email: string; status: string; roleId: number;
}) => client.query(`UPDATE "Users" SET "FullName"=$2,"Phone"=$3,"Email"=$4,"Status"=$5::varchar,"RoleID"=$6::int,
  "AuthVersion"="AuthVersion" + CASE WHEN "Status" IS DISTINCT FROM $5::varchar OR "RoleID" IS DISTINCT FROM $6::int THEN 1 ELSE 0 END,
  "UpdatedAt"=CURRENT_TIMESTAMP WHERE "UserID"=$1`,
  [userId, fields.fullName, fields.phone, fields.email, fields.status, fields.roleId]);

export const saveOwnProfileFields = (client: PoolClient, userId: number, fields: Record<string, unknown>) => {
  const keys = Object.keys(fields);
  return client.query('UPDATE "Users" SET ' + keys.map((key, i) => '"' + key + '"=$' + (i + 2)).join(',') + ',"UpdatedAt"=CURRENT_TIMESTAMP WHERE "UserID"=$1',
    [userId, ...Object.values(fields)]);
};
