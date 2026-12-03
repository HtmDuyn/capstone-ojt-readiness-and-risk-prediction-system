import { query } from '../../../config/database';

export const findImportAccountEmailIds = async (batchId: string | number) =>
  (await query<{ id: string }>(`SELECT e."EmailID"::text AS id FROM "EmailOutbox" e
    JOIN "AccountImportRows" r ON r."UserID"=e."UserID" AND r."Action"='CREATED'
    JOIN "AccountImportBatches" b ON b."BatchID"=r."BatchID"
    WHERE r."BatchID"=$1 AND e."Kind"='ACCOUNT' AND e."CreatedAt"=b."CreatedAt"`, [batchId])).rows.map(row => row.id);

export const findAccountEmailStatuses = async (emailIds: string[]) =>
  (await query<{ Status: string; LastError: string | null }>(
    `SELECT "Status","LastError" FROM "EmailOutbox" WHERE "EmailID"=ANY($1::bigint[])`, [emailIds])).rows;
