import type { PoolClient } from 'pg';

export async function findActiveEnterpriseId(client: PoolClient, userId: number): Promise<number | undefined> {
  const result = await client.query<{ EnterpriseID: number }>(
    `SELECT eu."EnterpriseID" FROM "EnterpriseUsers" eu
     JOIN "Enterprises" e ON e."EnterpriseID"=eu."EnterpriseID"
     WHERE eu."UserID"=$1 AND e."Status"='ACTIVE' AND e."DeletedAt" IS NULL`,
    [userId],
  );
  return result.rows[0]?.EnterpriseID;
}
