import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { loadAcademicProgress,progressFromData } from '../../students/progress/academic-progress';
import { evaluateEligibility } from '../checks/eligibility.service';
import { PASSED_OJT202_REASON,saveOjtEligibilityResults } from '../official-results/frontend-results.service';
import * as assessmentRepo from './automatic-assessment.repository';

type Milestone = 'BLOCK10' | 'BLOCK3' | 'SEMESTER';

type AssessmentSource = 'AUTOMATIC' | 'IMPORT' | 'MANUAL';

export type OjtAssessmentSummary = {
  checkedCount: number;
  savedCount: number;
  eligibleCount: number;
  notEligibleCount: number;
  reviewRequiredCount: number;
  assignedCount: number;
  waitingCount: number;
  excludedPassedOjt202Count: number;
};

const endOfDay = (date: string) => Date.parse(date + 'T00:00:00+07:00') + 86_400_000;

export async function nextOjtAssessment(client?: PoolClient) {
  const periods = await assessmentRepo.pendingAssessmentPeriods(client);
  const milestones = periods.flatMap(period => {
    const milestones: { milestone: Milestone; date: string | null }[] = [
      { milestone: 'BLOCK10', date: period.block10End },
      { milestone: 'BLOCK3', date: period.block3End },
      { milestone: 'SEMESTER', date: period.end },
    ];
    return milestones.flatMap(({ milestone, date }) => date && date <= period.end && !period.completed.includes(milestone)
      ? [{ periodId: period.id, milestone, dueAt: endOfDay(date) }] : []);
  }).sort((a, b) => a.dueAt - b.dueAt || a.periodId - b.periodId);
  return milestones[0] ?? null;
}

export async function processDueOjtAssessment(calendarLock: 'try' | 'wait' = 'try') {
  return academicTransaction(async client => {
    const now = new Date(await assessmentRepo.databaseClock(client)).getTime();
    const next = await nextOjtAssessment(client);
    if (!next || next.dueAt > now) return false;

    const actor = await assessmentRepo.assessmentActor(client);
    if (!actor) return false;

    const { periodId, milestone, dueAt } = next;
    await assessOjtStudents(client, actor.UserID,
      `auto-ojt:${periodId}:${milestone}:program-credits`, 'AUTOMATIC');
    await assessmentRepo.markMilestoneAssessed(client,periodId,milestone,new Date(dueAt));
    return true;
  }, undefined, calendarLock);
}

export async function runManualOjtAssessment(actorId: number): Promise<OjtAssessmentSummary> {
  return academicTransaction(async client => {
    return assessOjtStudents(client, actorId, `manual-ojt:${randomUUID()}`, 'MANUAL');
  });
}

export async function assessOjtStudents(
  client: PoolClient,
  actorId: number,
  batchKey: string,
  source: AssessmentSource,
): Promise<OjtAssessmentSummary> {
  // Serialize every entry point so import, cron, and manual runs cannot overwrite
  // each other's result snapshots while reading the same academic history.
  await assessmentRepo.lockEligibilityAssessment(client);

  const excludedPassedOjt202Count = await assessmentRepo.passedOjt202StudentCount(client);
  const passedReason = PASSED_OJT202_REASON;
  const rule = { version: 0, minCredits: 0, defaultRule: true };
  await assessmentRepo.markPassedOjt202Eligible(client,passedReason,actorId,rule);

  const students = await assessmentRepo.lockAssessmentStudents(client);

  const summary: OjtAssessmentSummary = {
    checkedCount: students.length, savedCount: 0, eligibleCount: 0, notEligibleCount: 0,
    reviewRequiredCount: 0, assignedCount: 0, waitingCount: 0, excludedPassedOjt202Count,
  };
  const ruleSnapshot = { version: 0, minCredits: 0, defaultRule: true };

  for (let offset = 0; offset < students.length; offset += 10000) {
    const results = [];
    for (const student of students.slice(offset, offset + 10000)) {
      if (student.ProgramMinCredits == null) throw Object.assign(new Error('Thiếu mức tín chỉ xét OJT cho khung chương trình của sinh viên.'), { statusCode: 409, errorCode: 'PROGRAM_ELIGIBILITY_CREDITS_REQUIRED' });
      const programRule = { MinCredits: Number(student.ProgramMinCredits) };
      const progress = await loadAcademicProgress(client, student.StudentID);
      const decision = evaluateEligibility({
        student, semester: { OJTSemesterID: null }, rule: { ...programRule, MaxUnpassedCourses: null },
        progress: progressFromData(progress), attempts: progress.attempts, aliases: progress.aliases,
      });
      results.push({
        studentId: student.StudentID,
        status: decision.status,
        earnedCredits: decision.earnedCredits,
        unpassedCourseCount: decision.unpassedCourseCount,
        reasons: decision.reasons.map((reason: string) => reason === 'MIN_CREDITS_NOT_MET'
          ? `Còn thiếu ${decision.missingCredits} tín chỉ so với mức ${student.ProgramMinCredits}.`
          : reason === 'STUDENT_NOT_ACTIVE' ? 'Sinh viên hoặc tài khoản không hoạt động.' : reason),
        academicIssues: decision.academicIssues,
        checkedAt: new Date().toISOString(),
      });
    }

    if (!results.length) continue;
    const saved = await saveOjtEligibilityResults({
      source: 'BACKEND', idempotencyKey: `${batchKey}:${offset}`, rule: ruleSnapshot, results,
    }, actorId, client, source);
    summary.savedCount += saved.savedCount;
    summary.eligibleCount += saved.eligibleCount;
    summary.assignedCount += saved.assignedCount;
    summary.waitingCount += saved.waitingCount;
    summary.notEligibleCount += results.filter(result => result.status === 'NOT_ELIGIBLE').length;
    summary.reviewRequiredCount += results.filter(result => result.status === 'REVIEW_REQUIRED').length;
  }

  return summary;
}
