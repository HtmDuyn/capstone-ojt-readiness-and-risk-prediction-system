import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,inputObject,positiveId,requiredText,score } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { audit } from '../../system/audit.repository';
import * as resultRepo from './frontend-results.repository';
import { PASSED_OJT202_REASON } from './frontend-results.repository';

type Status = 'ELIGIBLE' | 'NOT_ELIGIBLE' | 'REVIEW_REQUIRED';
export { calculatedEligibilitySql,latestOjt202PassedSql,PASSED_OJT202_REASON } from './frontend-results.repository';

export async function markImportedPassedOjt202(client: PoolClient, actorId: number, accountBatchId: string | number, studentIds: number[]) {
  if (!studentIds.length) return 0;
  const students = await resultRepo.importedPassedStudents(client,studentIds);
  if (!students.length) return 0;
  const checkedAt = new Date().toISOString();
  const results = students.map(student => ({
    studentId: Number(student.studentId), programId: student.programId,
    status: 'ELIGIBLE', earnedCredits: null, unpassedCourseCount: 0,
    reasons: [PASSED_OJT202_REASON], academicIssues: [], checkedAt,
    source: 'BACKEND', rule: { version: 0, minCredits: Number(student.minCredits), defaultRule: true, ruleSource: 'PROGRAM_ELIGIBILITY_CREDITS' },
  }));
  const key = `import-ojt202:${accountBatchId}`;
  const hash = createHash('sha256').update(JSON.stringify(results.map(result => [result.studentId, result.programId]))).digest('hex');
  const existing = await resultRepo.existingBatchHash(client,actorId,key);
  if (existing) {
    if (existing.RequestHash !== hash) throw invalid('OJT202 import batch belongs to different students.', 409, 'IDEMPOTENCY_CONFLICT');
    return Number(existing.SavedCount);
  }
  const batch = await resultRepo.createBatch(client,key,hash,actorId,results.length,results);
  await resultRepo.saveImportedPassedResults(client,results,batch.BatchID,batch.SavedAt,actorId);
  await audit(client, actorId, 'OJTEligibilityResultBatches', batch.BatchID,
    'SAVE_IMPORT_OJT202_ELIGIBILITY', null, { studentIds: results.map(result => result.studentId) });
  return results.length;
}

export interface OjtEligibilityResult {
  studentId: number; status: Status; earnedCredits: number | null; unpassedCourseCount: number;
  reasons: string[]; academicIssues: string[]; checkedAt: string;
}

function messages(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.length > 100) throw invalid(`${field} must be an array of at most 100 messages.`);
  return value.map(item => requiredText(item, field, 1000));
}

export function parseOjtEligibilityResults(body: unknown) {
  const input = inputObject(body, ['idempotencyKey', 'source', 'rule', 'results']);
  const idempotencyKey = requiredText(input.idempotencyKey, 'idempotencyKey', 100);
  if (input.source !== 'BACKEND') throw invalid('source must be BACKEND.');
  const rule = inputObject(input.rule, ['version', 'minCredits', 'maxUnpassedCourses', 'defaultRule']);
  if (typeof rule.version !== 'number' || !Number.isSafeInteger(rule.version) || rule.version < 0 ||
      typeof rule.minCredits !== 'number' || !Number.isFinite(rule.minCredits) || rule.minCredits < 0 ||
      (rule.maxUnpassedCourses !== undefined && (typeof rule.maxUnpassedCourses !== 'number' || !Number.isSafeInteger(rule.maxUnpassedCourses) || rule.maxUnpassedCourses < 0)))
    throw invalid('Invalid OJT policy snapshot.');
  // minCredits is retained in the request schema for compatibility only. The
  // authoritative threshold is resolved from ProgramEligibilityCredits per student.
  if (!Array.isArray(input.results) || !input.results.length || input.results.length > 10000) throw invalid('Provide 1 to 10000 results.');
  const seen = new Set<number>();
  const results = input.results.map((raw, index): OjtEligibilityResult => {
    const row = inputObject(raw, ['studentId', 'status', 'earnedCredits', 'unpassedCourseCount', 'reasons', 'academicIssues', 'checkedAt']);
    const studentId = positiveId(row.studentId, 'studentId');
    if (seen.has(studentId)) throw invalid(`Duplicate studentId at result ${index + 1}.`);
    seen.add(studentId);
    const status = enumValue(row.status, ['ELIGIBLE', 'NOT_ELIGIBLE', 'REVIEW_REQUIRED'], 'status') as Status;
    if (row.earnedCredits === undefined) throw invalid('earnedCredits is required (number or null).');
    const earnedCredits = score(row.earnedCredits, 10000, 'earnedCredits');
    if (typeof row.unpassedCourseCount !== 'number' || !Number.isInteger(row.unpassedCourseCount) || row.unpassedCourseCount < 0 || row.unpassedCourseCount > 10000) throw invalid('unpassedCourseCount must be an integer between 0 and 10000.');
    const reasons = messages(row.reasons, 'reasons'), academicIssues = messages(row.academicIssues, 'academicIssues');
    // Validate the credit rule here. The OJT202 completion gate is checked against
    // authoritative course history inside the save transaction below.
    if (status === 'REVIEW_REQUIRED') {
      if (!academicIssues.length) throw invalid('REVIEW_REQUIRED requires academicIssues.');
    } else {
      if (earnedCredits === null || academicIssues.length) throw invalid('A conclusive result needs credits and no academicIssues.');
      if (status === 'ELIGIBLE' && rule.maxUnpassedCourses !== undefined && row.unpassedCourseCount > (rule.maxUnpassedCourses as number)) throw invalid('status does not match the supplied unpassed course count.');
    }
    const rawTime = requiredText(row.checkedAt, 'checkedAt', 40);
    const checkedAt = new Date(rawTime);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(rawTime) || !Number.isFinite(checkedAt.getTime()) || new Date(rawTime.slice(0,10)).toISOString().slice(0,10) !== rawTime.slice(0,10) || checkedAt.getTime() > Date.now() + 5 * 60_000) throw invalid('checkedAt must be a valid ISO timestamp, not in the future.');
    return { studentId, status, earnedCredits, unpassedCourseCount: row.unpassedCourseCount, reasons, academicIssues, checkedAt: checkedAt.toISOString() };
  }).sort((a, b) => a.studentId - b.studentId);
  const requestHash = createHash('sha256').update(JSON.stringify({ source: input.source, rule, results })).digest('hex');
  return { idempotencyKey, source: 'BACKEND' as const, results, requestHash, rule };
}

export async function saveOjtEligibilityResults(
  body: unknown,
  actorId: number,
  existingClient: PoolClient,
  assessmentSource: 'AUTOMATIC' | 'IMPORT' | 'MANUAL',
) {
  const input = parseOjtEligibilityResults(body);
  return academicTransaction(async client => {
    const active: { version: number; maxUnpassedCourses?: number } = { version: 0 };
    if (typeof input.rule.maxUnpassedCourses === 'number') active.maxUnpassedCourses = input.rule.maxUnpassedCourses;
    if (input.rule.version !== 0)
      throw invalid('Quy tắc xét OJT đã thay đổi. Vui lòng xét lại.', 409, 'OJT_POLICY_CHANGED');
    const actor = await resultRepo.activeAcademicActor(client,actorId);
    if (!actor || !['ADMIN', 'ACADEMIC'].includes(actor.RoleCode)) throw invalid('Academic access required.', 403, 'FORBIDDEN');
    await resultRepo.lockResultBatchKey(client,actorId,input.idempotencyKey);
    const existing = await resultRepo.existingBatch(client,actorId,input.idempotencyKey);
    if (existing) {
      if (existing.RequestHash !== input.requestHash) throw invalid('This idempotency key belongs to different results.', 409, 'IDEMPOTENCY_CONFLICT');
      return { batchId: existing.BatchID, savedCount: existing.SavedCount,
        ...await resultRepo.recruitmentRosterSummary(client, existing.BatchID), replayed: true };
    }
    const ids = input.results.map(result => result.studentId);
    const students = await resultRepo.lockResultStudents(client,ids);
    if (students.length !== ids.length) throw invalid('One or more students do not exist or have been deleted.', 409, 'RESULT_STUDENT_NOT_FOUND');
    if (students.some(row => row.Status !== 'ACTIVE' || row.AccountStatus !== 'ACTIVE')) throw invalid('All students and their accounts must be active.', 409, 'RESULT_STUDENT_INACTIVE');
    const inputTimes = new Map(input.results.map(row => [row.studentId, new Date(row.checkedAt).getTime()]));
    if (students.some(row => row.HistoryUpdatedAt && new Date(row.HistoryUpdatedAt).getTime() > inputTimes.get(row.StudentID)!)) throw invalid('Course history changed after calculation. Recalculate before saving.', 409, 'ELIGIBILITY_RESULT_STALE');
    const current = await resultRepo.currentResults(client,ids);
    const previous = new Map(current.map(row => [row.StudentID, new Date(row.CheckedAt).getTime()]));
    if (input.results.some(row => (previous.get(row.studentId) ?? 0) > new Date(row.checkedAt).getTime())) throw invalid('Newer results already exist. Recalculate before saving.', 409, 'ELIGIBILITY_RESULT_STALE');
    const studentById = new Map(students.map(row => [row.StudentID, row]));
    const programCredits = await resultRepo.programCreditsFor(client,[...new Set(students.map(row => row.ProgramID).filter((id:number|null):id is number=>id!==null))]);
    const creditsByProgram = new Map(programCredits.map(row => [row.ProgramID, Number(row.Credits)]));
    for (const student of students) if (student.ProgramID == null || !creditsByProgram.has(student.ProgramID)) throw invalid('Thiếu mức tín chỉ xét OJT cho khung chương trình của sinh viên.', 409, 'PROGRAM_ELIGIBILITY_CREDITS_REQUIRED');
    const batch = await resultRepo.createBatch(client,input.idempotencyKey,input.requestHash,actorId,ids.length,input.results);
    const programs = new Map(students.map(row => [row.StudentID, row.ProgramID]));
    // One set-based upsert; no recalculation or per-student write round trips.
    const { maxUnpassedCourses, ...creditRule } = active;
    const savedRule = { ...creditRule, ruleSource: 'PROGRAM_ELIGIBILITY_CREDITS' };
    const records = input.results.map(result => {
      const student = studentById.get(result.studentId)!;
      const minCredits = creditsByProgram.get(student.ProgramID)!;
      const meetsCondition = result.earnedCredits !== null && result.earnedCredits >= minCredits
        && (active.maxUnpassedCourses === undefined || result.unpassedCourseCount <= active.maxUnpassedCourses);
      const status = student.HasPassedOjt202 ? 'ELIGIBLE'
        : result.academicIssues.length ? 'REVIEW_REQUIRED'
        : meetsCondition ? 'ELIGIBLE' : 'NOT_ELIGIBLE';
      if (result.status !== status && !student.HasPassedOjt202)
        throw invalid('OJT eligibility changed while the results were calculated. Recalculate before saving.', 409, 'ELIGIBILITY_STATUS_CHANGED');
      const reasons = student.HasPassedOjt202
        ? [...new Set([...result.reasons, PASSED_OJT202_REASON])]
        : result.reasons;
      return { ...result, status, reasons, source: input.source, policyVersion: active.version, rule: { ...savedRule, minCredits }, programId: programs.get(result.studentId) ?? null };
    });
    await resultRepo.saveResults(client,records,batch.BatchID,batch.SavedAt,actorId);
    await audit(client, actorId, 'OJTEligibilityResultBatches', batch.BatchID, `SAVE_${assessmentSource}_ELIGIBILITY`, null, { savedCount: ids.length, studentIds: ids });
    return { batchId: batch.BatchID, savedCount: ids.length,
      ...await resultRepo.recruitmentRosterSummary(client, batch.BatchID), replayed: false };
  }, existingClient);
}

export async function listOjtEligibilityResults(params: Record<string, unknown>) {
  const p = pagination(params, ['studentId', 'status']);
  const studentId = params.studentId === undefined ? null : positiveId(params.studentId, 'studentId');
  const status = params.status === undefined ? null : enumValue(params.status, ['ELIGIBLE', 'NOT_ELIGIBLE', 'REVIEW_REQUIRED'], 'status');
  return academicTransaction(async client => {
    const total = await resultRepo.resultCount(client,studentId,status);
    const rows = await resultRepo.resultPage(client,studentId,status,p.limit,p.offset);
    return { items: rows.map(row => ({ ...row.result, fullName: row.fullName, studentCode: row.studentCode })), total, page: p.page, limit: p.limit };
  });
}
