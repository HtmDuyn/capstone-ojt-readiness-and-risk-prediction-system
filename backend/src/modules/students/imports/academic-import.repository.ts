import type { PoolClient } from 'pg';
import { query } from '../../../config/database';

export const createAcademicImportBatch = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "AcademicImportBatches" ("Kind","IdempotencyKey","PayloadHash","SourceName","ImportedBy","Status","Summary","SourceAccountBatchID","CurriculumID") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING "BatchID"`, params);

export const createAcademicImportRow = (client:PoolClient, params:any[]) => client.query(`INSERT INTO "AcademicImportRows" ("BatchID","RowNumber","RawData","NormalizedData","Status","Errors","ResultID") VALUES ($1,$2,$3,$4,$5,$6,$7)`, params);

export async function listAcademicImportHistory(filters: {kind?: string; status?: string}, limit: number, offset: number) {
  const clauses: string[] = [], args: unknown[] = [];
  if (filters.kind !== undefined) { args.push(filters.kind); clauses.push(`"Kind"=$${args.length}`); }
  if (filters.status !== undefined) { args.push(filters.status); clauses.push(`"Status"=$${args.length}`); }
  return (await query(`WITH filtered AS (SELECT "BatchID" AS id,"Kind" AS kind,"SourceName" AS "sourceName","ImportedBy" AS "importedBy","Status" AS status,"Summary" AS summary,"CreatedAt" AS "createdAt","SourceAccountBatchID" AS "sourceAccountBatchId" FROM "AcademicImportBatches" ${clauses.length?'WHERE '+clauses.join(' AND '):''}),paged AS (SELECT * FROM filtered ORDER BY id DESC LIMIT $${args.length+1} OFFSET $${args.length+2}) SELECT (SELECT count(*)::int FROM filtered) AS total,COALESCE(jsonb_agg(to_jsonb(paged) ORDER BY id DESC) FILTER (WHERE id IS NOT NULL),'[]'::jsonb) AS items FROM paged`, [...args,limit,offset])).rows[0];
}
