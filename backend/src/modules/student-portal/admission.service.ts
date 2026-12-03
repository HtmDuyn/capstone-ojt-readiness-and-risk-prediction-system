import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../shared/errors';
import { officialEligibilityWithClient } from '../eligibility/checks/eligibility.service';
import { findCalculatedEligibility,findCurrentEligibility,findDirectEligibility,findEligibilityHandoff,findOpenRecruitmentRound,studentPassedOjt202 } from './admission.repository';
import type { Row } from './student-context.service';

async function currentOpenRound(client: PoolClient, semesterId: number) {
  return (await findOpenRecruitmentRound(client, [semesterId])).rows[0]?.WindowID as number | undefined;
}

// Use the live recruitment roster first, then check historical eligibility records.
export async function studentAdmission(client: PoolClient, studentId: number, semesterId: number,
  options: { lockSource?: boolean; official?: Row | null } = {}) {
  // Match QHDN's roster rule: only the latest OJT202 attempt determines whether
  // a student has already passed, regardless of older attempts.
  if ((await studentPassedOjt202(client, [studentId])).rows[0]?.passed) return null;

  const direct = (await findDirectEligibility(client, [studentId, semesterId])).rows[0];
  if (direct) {
    const { result } = direct;
    if (result?.status !== 'ELIGIBLE' || result?.isStale) return null;
    const roundId = direct.RoundID ?? await currentOpenRound(client, semesterId) ?? null;
    return {
      studentId, status: 'ELIGIBLE', isStale: false,
      earnedCredits: result.earnedCredits ?? null, missingCredits: 0,
      unpassedCourseCount: result.unpassedCourseCount ?? null,
      reasons: result.reasons ?? [], academicIssues: result.academicIssues ?? [],
      source: 'SAVED_ELIGIBILITY', handoffId: null, batchId: direct.BatchID,
      roundId, checkId: null,
    };
  }

  // Students with a current calculated ELIGIBLE result must be able to see an
  // open campaign even before QHDN has created a roster/handoff for them.
  const calculated = (await findCalculatedEligibility(client, [studentId])).rows[0]?.result;
  if (calculated?.status === 'ELIGIBLE' && calculated?.isStale === false) {
    const roundId = await currentOpenRound(client, semesterId) ?? null;
    return {
      studentId, status: 'ELIGIBLE', isStale: false,
      earnedCredits: calculated.earnedCredits ?? null, missingCredits: calculated.missingCredits ?? 0,
      unpassedCourseCount: calculated.unpassedCourseCount ?? null,
      reasons: calculated.reasons ?? [], academicIssues: calculated.academicIssues ?? [],
      source: roundId ? 'SAVED_ELIGIBILITY' : 'CALCULATED_ELIGIBILITY',
      handoffId: null, batchId: calculated.batchId,
      roundId, checkId: null,
    };
  }
  const handoff = (await findEligibilityHandoff(client, [studentId, semesterId])).rows[0];
  if (!handoff) return null;
  let result: Row | null;
  let isStale: boolean;
  const saved = handoff.CalculatedBatchID != null;
  if (saved) {
    result = (await findCurrentEligibility(client, [studentId])).rows[0]?.result ?? null;
    isStale = !result || result.batchId !== handoff.CalculatedBatchID || result.isStale === true;
    if (isStale) result = handoff.Snapshot?.calculatedEligibility ?? result;
  } else {
    result = options.official !== undefined ? options.official : await officialEligibilityWithClient(client, studentId, semesterId,
      { lockSource: options.lockSource ?? false });
    isStale = !result || result.isStale === true;
  }
  return {
    studentId, status: result?.status ?? 'REVIEW_REQUIRED', isStale,
    earnedCredits: result?.earnedCredits ?? null,
    missingCredits: result?.missingCredits ?? (result?.earnedCredits == null || result?.rule?.minCredits == null
      ? null : Math.max(0, result.rule.minCredits - result.earnedCredits)),
    unpassedCourseCount: result?.unpassedCourseCount ?? null,
    reasons: result?.reasons ?? [], academicIssues: result?.academicIssues ?? [],
    source: saved ? 'FRONTEND_HANDOFF' : 'OFFICIAL_CHECK', handoffId: handoff.HandoffID,
    batchId: saved ? handoff.CalculatedBatchID : undefined, handedOffAt: handoff.CreatedAt,
    checkId: saved ? null : result?.checkId ?? null,
  };
}

export async function requireStudentAdmission(client: PoolClient, studentId: number, semesterId: number) {
  const result = await studentAdmission(client, studentId, semesterId, { lockSource: true });
  if (!result) throw invalid('Saved OJT eligibility is required.', 403, 'ELIGIBLE_HANDOFF_REQUIRED');
  if (result.isStale || result.status !== 'ELIGIBLE') throw invalid('A valid OJT eligibility result is required.', 409,
    result.isStale ? 'ELIGIBILITY_HANDOFF_STALE' : 'CONFIRMED_ELIGIBILITY_REQUIRED');
  return result;
}
