import { pool } from '../../config/database';
import { loadAcademicProgress, progressFromData } from './academic-progress';
import { invalid, positiveId } from './student.validation';

type ProgressSummary = {
  studentId: number;
  gpa: number | null;
  gpaScale: number | null;
  gpaCredits: number | null;
  earnedCredits: number | null;
  totalCredits: number | null;
  ojtEligibleCredits: number | null;
  computedAt: string;
};

type SummaryRow = {
  studentId: number;
  revision: string | null;
  fresh: boolean | null;
  gpa: string | null;
  gpaScale: number | null;
  gpaCredits: string | null;
  earnedCredits: string | null;
  totalCredits: string | null;
  ojtEligibleCredits: string | null;
  computedAt: Date | null;
};

const summarySql = `SELECT s."StudentID" AS "studentId", cache.xmin::text AS revision,
    (cache."IsDirty" = false AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID"
      AND cache."ComputedAt" IS NOT NULL) AS fresh,
    cache."Gpa" AS gpa, cache."GpaScale" AS "gpaScale", cache."GpaCredits" AS "gpaCredits",
    cache."EarnedCredits" AS "earnedCredits", cache."TotalCredits" AS "totalCredits",
    cache."OjtEligibleCredits" AS "ojtEligibleCredits", cache."ComputedAt" AS "computedAt"
  FROM "Students" s
  LEFT JOIN "StudentAcademicProgressCache" cache USING ("StudentID")
  WHERE s."StudentID" = ANY($1::int[])`;

function numeric(value: string | number | null | undefined): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function summaryFromRow(row: SummaryRow): ProgressSummary {
  return {
    studentId: row.studentId, gpa: numeric(row.gpa), gpaScale: row.gpaScale,
    gpaCredits: numeric(row.gpaCredits), earnedCredits: numeric(row.earnedCredits),
    totalCredits: numeric(row.totalCredits), ojtEligibleCredits: numeric(row.ojtEligibleCredits),
    computedAt: row.computedAt!.toISOString(),
  };
}

async function refreshStudentSummary(studentId: number): Promise<ProgressSummary | undefined> {
  const client = await pool!.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL statement_timeout = '15s'");
    const { rows: [saved] } = await client.query<SummaryRow>(summarySql, [[studentId]]);
    if (!saved || saved.fresh) {
      await client.query('COMMIT');
      return saved && summaryFromRow(saved);
    }

    const data = await loadAcademicProgress(client, studentId);
    const progress = progressFromData(data);
    await client.query('COMMIT');

    const summary: ProgressSummary = {
      studentId, gpa: numeric(progress.gpa), gpaScale: numeric(progress.gpaScale),
      gpaCredits: numeric(progress.gpaCredits), earnedCredits: numeric(progress.credits.earned),
      totalCredits: numeric(progress.credits.total),
      ojtEligibleCredits: numeric(progress.credits.historyOjtEarned ?? progress.credits.ojtEarned ?? progress.credits.earned ?? 0),
      computedAt: new Date().toISOString(),
    };

    // Source writes update this row, even when it was already dirty. Publish
    // only if its version still matches the inputs from the read-only snapshot.
    // SKIP LOCKED lets an active source write win without waiting for its lock.
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '5s'");
    if (saved.revision !== null) {
      const published = await client.query(
        `WITH target AS (
           SELECT "StudentID" FROM "StudentAcademicProgressCache"
           WHERE "StudentID" = $1 AND xmin::text = $2 FOR UPDATE SKIP LOCKED
         )
         UPDATE "StudentAcademicProgressCache" cache SET "ProgramID" = $3, "Gpa" = $4, "GpaScale" = $5,
           "GpaCredits" = $6, "EarnedCredits" = $7, "TotalCredits" = $8, "OjtEligibleCredits" = $9,
           "Issues" = $10::jsonb, "IsDirty" = false, "ComputedAt" = $11, "UpdatedAt" = clock_timestamp()
         FROM target WHERE cache."StudentID" = target."StudentID"`,
        [studentId, saved.revision, data.program?.ProgramID ?? null, summary.gpa, summary.gpaScale,
          summary.gpaCredits, summary.earnedCredits, summary.totalCredits, summary.ojtEligibleCredits,
          JSON.stringify(progress.issues ?? []), summary.computedAt],
      );
      // A source write or lock won the race. Never return the obsolete calculation.
      if (!published.rowCount) { await client.query('COMMIT'); return undefined; }
    } else {
      // A missing cache row must be persisted too. Source invalidation wins conflicts.
      const inserted=await client.query(`INSERT INTO "StudentAcademicProgressCache"
        ("StudentID","ProgramID","Gpa","GpaScale","GpaCredits","EarnedCredits","TotalCredits","OjtEligibleCredits","Issues","IsDirty","ComputedAt","UpdatedAt")
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,false,$10,clock_timestamp())
        ON CONFLICT ("StudentID") DO NOTHING`,
        [studentId,data.program?.ProgramID??null,summary.gpa,summary.gpaScale,summary.gpaCredits,
          summary.earnedCredits,summary.totalCredits,summary.ojtEligibleCredits,JSON.stringify(progress.issues??[]),summary.computedAt]);
      if(!inserted.rowCount){await client.query('COMMIT');return undefined;}
    }
    await client.query('COMMIT');
    return summary;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

// A batch enqueues only its next miss. Concurrent requests for the same
// student share a refresh, and this work uses at most one pool connection.
const pending = new Map<string, {
  signals: Set<AbortSignal | undefined>;
  request: Promise<ProgressSummary | undefined>;
}>();
let refreshQueue = Promise.resolve();

function refreshOne({ studentId, revision }: SummaryRow, signal?: AbortSignal): Promise<ProgressSummary | undefined> {
  const key = `${studentId}:${revision}`;
  const existing = pending.get(key);
  if (existing) {
    existing.signals.add(signal);
    return existing.request;
  }
  const signals = new Set([signal]);
  const request = refreshQueue.then(() => {
    if ([...signals].some(caller => !caller?.aborted)) return refreshStudentSummary(studentId);
  }).finally(() => pending.delete(key));
  pending.set(key, { signals, request });
  refreshQueue = request.then(() => undefined, () => undefined);
  return request;
}

export async function getAcademicProgressSummaries(rawIds: unknown, signal?: AbortSignal): Promise<{ items: ProgressSummary[]; pendingIds:number[] }> {
  if (typeof rawIds !== 'string' || !rawIds.trim()) throw invalid('ids is required.');
  const parts = rawIds.split(',');
  if (parts.length > 100) throw invalid('Request no more than 100 student summaries at a time.');
  const ids = [...new Set(parts.map(value => positiveId(value.trim(), 'ids')))];
  if (!pool) throw invalid('Database is not configured.', 503, 'DATABASE_UNAVAILABLE');

  signal?.throwIfAborted();
  const { rows } = await pool.query<SummaryRow>(summarySql, [ids]);
  const saved = new Map(rows.map(row => [row.studentId, row]));
  const items: ProgressSummary[] = [];
  const pendingIds:number[]=[];
  for (const id of ids) {
    signal?.throwIfAborted();
    const row = saved.get(id);
    if (!row) continue;
    if (row.fresh) {
      items.push(summaryFromRow(row));
      continue;
    }
    pendingIds.push(id);
    // Do not keep an HTTP request waiting behind up to 100 sequential calculations.
    // A bounded background queue reserves at most one pool connection for refreshes.
    if(pending.size<100)void refreshOne(row).catch(()=>undefined);
  }
  return { items,pendingIds };
}
