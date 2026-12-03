import type { PoolClient } from 'pg';

const profileColumns = new Set(['Name', 'Address', 'Industry', 'ContactPersonName', 'ContactPhone', 'ContactEmail']);

export const lockEnterpriseProfile = async (client: PoolClient, companyId: number, userId: number) =>
  (await client.query(`SELECT e.*,eu."EnterpriseUserID",eu."PositionTitle",u."UserID",u."Username",u."FullName",u."Email",u."Phone" FROM "Enterprises" e JOIN "EnterpriseUsers" eu ON eu."EnterpriseID"=e."EnterpriseID" JOIN "Users" u ON u."UserID"=eu."UserID" WHERE e."EnterpriseID"=$1 AND eu."UserID"=$2 AND e."DeletedAt" IS NULL AND e."Status"='ACTIVE' FOR UPDATE OF e,eu`, [companyId, userId])).rows[0];

export async function saveEnterpriseProfile(client: PoolClient, companyId: number, changes: Record<string, unknown>) {
  const keys = Object.keys(changes);
  if (!keys.length) return;
  if (keys.some(key => !profileColumns.has(key))) throw new Error('Unknown enterprise profile column');
  await client.query('UPDATE "Enterprises" SET ' + keys.map((key, index) => `"${key}"=$${index + 2}`).join(',') + ' WHERE "EnterpriseID"=$1', [companyId, ...Object.values(changes)]);
}

export const saveEnterprisePositionTitle = (client: PoolClient, companyId: number, userId: number, title: string | null) =>
  client.query('UPDATE "EnterpriseUsers" SET "PositionTitle"=$3 WHERE "EnterpriseID"=$1 AND "UserID"=$2', [companyId, userId, title]);
