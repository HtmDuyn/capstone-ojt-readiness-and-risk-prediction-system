import { inputError as invalid } from '../../../shared/errors';
import { positiveId } from '../../../shared/validation/primitives';
import { loadAcademicProgress,progressFromData } from './academic-progress';
import type { SummaryRow } from './academic-progress-cache.repository';
import * as cacheRepo from './academic-progress-cache.repository';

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
  const {saved,computed}=await cacheRepo.readCacheSnapshot(studentId,async client=>{
    const data=await loadAcademicProgress(client,studentId);
    return {data,progress:progressFromData(data)};
  });
  if(!saved||saved.fresh)return saved&&summaryFromRow(saved);
  if(!computed)return undefined;
  const {data,progress}=computed;
  const summary:ProgressSummary={studentId,gpa:numeric(progress.gpa),gpaScale:numeric(progress.gpaScale),
    gpaCredits:numeric(progress.gpaCredits),earnedCredits:numeric(progress.credits.earned),
    totalCredits:numeric(progress.credits.total),
    ojtEligibleCredits:numeric(progress.credits.historyOjtEarned??progress.credits.ojtEarned??progress.credits.earned??0),
    computedAt:new Date().toISOString()};
  const published=await cacheRepo.publishCacheSnapshot(saved,{programId:data.program?.ProgramID??null,
    gpa:summary.gpa,gpaScale:summary.gpaScale,gpaCredits:summary.gpaCredits,earnedCredits:summary.earnedCredits,
    totalCredits:summary.totalCredits,ojtEligibleCredits:summary.ojtEligibleCredits,issues:progress.issues??[],computedAt:summary.computedAt});
  return published?summary:undefined;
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
  if(!cacheRepo.cacheAvailable())throw invalid('Database is not configured.',503,'DATABASE_UNAVAILABLE');

  signal?.throwIfAborted();
  const rows = await cacheRepo.cacheRows(ids);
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
