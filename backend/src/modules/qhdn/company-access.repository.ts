import type { PoolClient } from 'pg';

export const lockCompanyAccess = (client: PoolClient, params: any[]) =>
  client.query('SELECT * FROM "Enterprises" WHERE "EnterpriseID"=$1 AND "DeletedAt" IS NULL FOR UPDATE', params);

export const saveCompanyAccess = (client: PoolClient, params: any[]) =>
  client.query('UPDATE "Enterprises" SET "Status"=$2 WHERE "EnterpriseID"=$1 RETURNING *', params);

export const revokeCompanySessions = (client: PoolClient, params: any[]) =>
  client.query(`UPDATE "Users" u SET "AuthVersion"="AuthVersion"+1,"UpdatedAt"=now()
      WHERE EXISTS (SELECT 1 FROM "EnterpriseUsers" membership WHERE membership."UserID"=u."UserID" AND membership."EnterpriseID"=$1)
        AND EXISTS (SELECT 1 FROM "Roles" role WHERE role."RoleID"=u."RoleID" AND role."RoleCode"='ENTERPRISE')
      RETURNING u."UserID" AS id`, params);
