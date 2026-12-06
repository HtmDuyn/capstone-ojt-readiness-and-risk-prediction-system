import type { PoolClient } from 'pg';
import { type ImportInput } from './import.validation';

type ImportRow = ImportInput['rows'][number];

export const existingImportCourseCodes = async (client: PoolClient, codes: string[]) =>
  (await client.query<{ code: string }>('SELECT DISTINCT upper(btrim("CourseCode")) AS code FROM "Courses" WHERE upper(btrim("CourseCode")) = ANY($1::text[])', [codes])).rows.map(row => row.code);

export const highestReservedEnterpriseCode = async (client: PoolClient): Promise<string> => {
  const result = await client.query<{ value: string }>(`SELECT COALESCE(max(reserved.number),0)::text AS value FROM (
    SELECT substring("EnterpriseCode" from 3)::numeric AS number FROM "Enterprises"
      WHERE "EnterpriseCode" ~* '^DN[0-9]+$'
    UNION ALL
    SELECT substring("Username" from 14)::numeric AS number FROM "Users"
      WHERE "Username" ~* '^enterprise_dn[0-9]+$'
  ) reserved`);
  return result.rows[0].value;
};

export const findActiveImportActorRole = async (client: PoolClient, actorId: number) =>
  (await client.query<{ RoleCode: string }>('SELECT r."RoleCode" FROM "Users" u JOIN "Roles" r ON r."RoleID"=u."RoleID" WHERE u."UserID"=$1 AND u."Status"=\'ACTIVE\'', [actorId])).rows[0]?.RoleCode;

export const lockImportResources = async (client: PoolClient) => {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('academic-calendar'))");
  await client.query("SELECT pg_advisory_xact_lock(hashtext('account-provisioning'))");
};

export const findAccountImportBatch = async (client: PoolClient, key: string) =>
  (await client.query('SELECT * FROM "AccountImportBatches" WHERE "IdempotencyKey"=$1', [key])).rows[0];

export const findAcademicImportBatchId = async (client: PoolClient, batchId: string | number) =>
  (await client.query('SELECT "BatchID" FROM "AcademicImportBatches" WHERE "SourceAccountBatchID"=$1', [batchId])).rows[0]?.BatchID;

export const findStudentIdentities = async (client: PoolClient, code: string, email: string) =>
  (await client.query(`SELECT s."StudentID" AS entity_id,s."StudentCode",s."DeletedAt",u."UserID",u."Email",r."RoleCode"
    FROM "Users" u JOIN "Roles" r ON r."RoleID"=u."RoleID" LEFT JOIN "Students" s ON s."UserID"=u."UserID"
    WHERE upper(s."StudentCode")=$1 OR lower(u."Email")=$2`, [code, email])).rows;

export const usernameExists = async (client: PoolClient, username: string) =>
  Boolean((await client.query('SELECT 1 FROM "Users" WHERE "Username"=$1', [username])).rowCount);

export const findEnterpriseIdentities = async (client: PoolClient, code: string, email: string) =>
  (await client.query(`SELECT e."EnterpriseID" AS entity_id,e."EnterpriseCode",e."DeletedAt",e."Status" AS "EnterpriseStatus",u."UserID",u."Email",u."Status" AS "UserStatus",r."RoleCode"
    FROM "Enterprises" e LEFT JOIN "EnterpriseUsers" eu ON eu."EnterpriseID"=e."EnterpriseID"
    LEFT JOIN "Users" u ON u."UserID"=eu."UserID" LEFT JOIN "Roles" r ON r."RoleID"=u."RoleID"
    WHERE upper(e."EnterpriseCode")=$1 OR lower(u."Email")=$2 ORDER BY u."UserID"`, [code, email])).rows;

export const findUserIdByEmail = async (client: PoolClient, email: string) =>
  (await client.query<{ UserID: number }>('SELECT "UserID" FROM "Users" WHERE lower("Email")=$1', [email])).rows[0]?.UserID;

export const createAccountImportBatch = async (client: PoolClient, input: ImportInput, payloadHash: string, actorId: number, summary: unknown) =>
  (await client.query<{ BatchID: string }>('INSERT INTO "AccountImportBatches" ("IdempotencyKey","PayloadHash","Kind","OJTSemesterID","ImportedBy","Summary","RecruitmentWindowID") VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING "BatchID"',
    [input.idempotencyKey, payloadHash, input.kind, input.semesterId ?? null, actorId, summary, input.windowId ?? null])).rows[0].BatchID;

export const createImportedUser = async (client: PoolClient, kind: ImportInput['kind'], row: ImportRow, hash: string, expiresAt: Date) =>
  (await client.query<{ UserID: number }>('INSERT INTO "Users" ("Username","Email","FullName","PasswordHash","RoleID","MustChangePassword","TemporaryPasswordExpiresAt") SELECT $1,$2,$3,$4,"RoleID",true,$5 FROM "Roles" WHERE "RoleCode"=$6 RETURNING "UserID"',
    [`${kind.toLowerCase()}_${row.code}`, row.email, row.fullName, hash, expiresAt, kind])).rows[0]?.UserID;

export const queueImportedAccountEmail = (client: PoolClient, userId: number, email: string, payload: string, expiresAt: Date) =>
  client.query('INSERT INTO "EmailOutbox" ("UserID","Recipient","EncryptedPayload","ExpiresAt") VALUES ($1,$2,$3,$4)', [userId, email, payload, expiresAt]);

export const notifyImportedAccount = (client: PoolClient, userId: number) =>
  client.query(`INSERT INTO "Notifications" ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt")
    VALUES ($1,'Tài khoản hệ thống OJT đã được tạo',$2,'IN_APP','ACCOUNT_CREATED',$1,now())`,
    [userId, 'Thông tin đăng nhập đã được xếp hàng gửi đến email của bạn. Vui lòng đổi mật khẩu tạm sau khi đăng nhập.']);

export const createImportedStudent = async (client: PoolClient, userId: number, code: string) =>
  (await client.query<{ StudentID: number }>('INSERT INTO "Students" ("UserID","StudentCode","Status") VALUES ($1,$2,\'ACTIVE\') RETURNING "StudentID"', [userId, code])).rows[0].StudentID;

export const updateImportedUserName = (client: PoolClient, userId: number, fullName: string) =>
  client.query('UPDATE "Users" SET "FullName"=$2,"UpdatedAt"=now() WHERE "UserID"=$1', [userId, fullName]);

export const createImportedEnterprise = async (client: PoolClient, row: ImportRow, contactPersonName: string | null) =>
  (await client.query<{ EnterpriseID: number }>(`INSERT INTO "Enterprises" ("EnterpriseCode","Name","Address","ContactEmail","ContactPersonName","ContactPhone","IsPriorityPartner","Industry","Status")
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ACTIVE') RETURNING "EnterpriseID"`,
    [row.code, row.name, row.address ?? null, row.email, contactPersonName, row.contactPhone ?? null, row.isPriorityPartner ?? false, row.industry ?? null])).rows[0].EnterpriseID;

export const linkImportedEnterpriseUser = (client: PoolClient, userId: number, enterpriseId: number) =>
  client.query('INSERT INTO "EnterpriseUsers" ("UserID","EnterpriseID","PositionTitle") VALUES ($1,$2,\'HR\') ON CONFLICT ("UserID") DO NOTHING', [userId, enterpriseId]);

export const recordAccountImportRow = (client: PoolClient, batchId: string, rowNumber: number, row: ImportRow, userId: number, action: string) =>
  client.query('INSERT INTO "AccountImportRows" ("BatchID","RowNumber","SourceCode","UserID","Action") VALUES ($1,$2,$3,$4,$5)', [batchId, rowNumber, row.code, userId, action]);
