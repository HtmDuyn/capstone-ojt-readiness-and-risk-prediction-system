import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import { type Actor } from '../../../shared/actor.types';
import { inputError as invalid } from '../../../shared/errors';
import { positiveId } from '../../../shared/validation/primitives';
import { activeRule,evaluateEligibility } from '../../eligibility/checks/eligibility.service';
import { loadAcademicProgress,progressFromData } from '../../students/progress/academic-progress';
import { coursePlanWithClient } from '../planning/course-plan.service';
import { buildRiskAndRoadmap } from '../risk/ojt-risk.service';
import { ownStudent,type Row } from '../student-context.service';
import { summaryWithClient } from './academic.service';
import type { AssessmentReadContext } from './assessment-read-context';
import { findCurrentPeriodDate,findPeriodStaffName,findStudentOjtSemester,findStudyPeriodOwner } from './study-period.repository';

// Show this student's study periods and any upcoming semester with a recorded OJT enrollment.
export async function studyPeriodsWithClient(c: PoolClient, student: Row) {
  const items = (await findStudyPeriodOwner(c, [student.StudentID, student.CurrentSemester])).rows;
  return { items, currentAcademicPeriodId: items.find(item => item.isCurrent)?.id ?? items[0]?.id ?? null };
}

export async function studyPeriods(params: Row, actor: Actor) {
  if (Object.keys(params).length) throw invalid('This endpoint does not accept query parameters.');
  return readTransaction(async c => studyPeriodsWithClient(c, await ownStudent(c, actor)));
}

// A retake does not count as a second subject in the same recorded semester.
export function inferStudySemester(attempts: Awaited<ReturnType<typeof loadAcademicProgress>>['attempts']): number | null {
  const subjectsBySemester = new Map<number, Set<number>>();
  let latest: number | null = null;
  for (const { courseId, semesterTaken, status } of attempts) {
    if (!Number.isInteger(semesterTaken) || semesterTaken < 0 || semesterTaken > 9
      || !['IN_PROGRESS', 'PASSED', 'FAILED', 'RECOGNIZED'].includes(status)) continue;
    const subjects = subjectsBySemester.get(semesterTaken) ?? new Set<number>();
    subjects.add(courseId);
    subjectsBySemester.set(semesterTaken, subjects);
    if (subjects.size >= 2 && (latest === null || semesterTaken > latest)) latest = semesterTaken;
  }
  return latest;
}

export async function studyOverview(params: Row, actor: Actor) {
  for (const key of Object.keys(params)) if (!['academicPeriodId', 'view'].includes(key)) throw invalid(`Unknown study parameter: ${key}.`);
  if (params.view !== undefined && params.view !== 'current') throw invalid('Unknown study view.');
  const live = params.view === 'current';
  if (live && params.academicPeriodId !== undefined) throw invalid('Current academic data does not accept a period filter.');
  const requested = live ? null : positiveId(params.academicPeriodId, 'academicPeriodId');
  return readTransaction(async c => {
    const student = await ownStudent(c, actor);
    const catalog = await studyPeriodsWithClient(c, student);
    const period: Row | null = catalog.items.find(item => live ? item.isCurrent : item.id === requested) ?? null;
    if (!live && !period) throw invalid('Chỉ được xem học kỳ đang học hoặc đã học của chính mình.', 404, 'STUDY_PERIOD_NOT_FOUND');
    const historical = !live && !period!.isCurrent;
    const cutoff = historical
      ? (await findCurrentPeriodDate(c, [period!.endDate])).rows[0].cutoff as string
      : null;
    // Live reads include the latest grades, retakes and confirmed choices, with
    // no cutoff inherited from an expired academic period.
    const source = await loadAcademicProgress(c, student.StudentID, undefined, cutoff ?? undefined);
    const currentSemester = historical ? period!.curriculumSemester : inferStudySemester(source.attempts);
    const progress = progressFromData(source,false,false);
    // Resolve the single OJT target internally; it is not the student's study filter.
    const target = (await findStudentOjtSemester(c, [student.StudentID,student.ProgramID])).rows[0]?.OJTSemesterID ?? null;
    const configuredRule = await activeRule(c, student.ProgramID, target ?? 0);
    const rule = configuredRule?.Status === 'PUBLISHED' && configuredRule.ProgramID === student.ProgramID
      && (configuredRule.OJTSemesterID === null || configuredRule.OJTSemesterID === target) ? configuredRule : null;
    const current = evaluateEligibility({ student, semester: { OJTSemesterID: target }, rule, progress, attempts: source.attempts, aliases: source.aliases });
    const reads: AssessmentReadContext = { source, historical, studyPeriod: { curriculumSemester: currentSemester, referenceDate: cutoff ? new Date(cutoff + '+07:00') : new Date() } };
    const academic = await summaryWithClient(c, student.StudentID, target, source, { current, official: null }, reads, rule??undefined);
    academic.academicWarning.computedAt = new Date().toISOString();
    // Historic terms are for transcripts and accumulated progress only.
    // Risk and the personal roadmap are evaluated only for the ongoing semester.
    let assessment: ReturnType<typeof buildRiskAndRoadmap> | null = null;
    if (!historical) {
      const canPlan = academic.earlyWarning.available && academic.academicWarning.level !== 'INSUFFICIENT_DATA';
      const plan = canPlan ? await coursePlanWithClient(c, student.StudentID, reads) : null;
      const identity = (await findPeriodStaffName(c, [actor.userId])).rows[0];
      assessment = buildRiskAndRoadmap({ id: student.StudentID, fullName: identity.FullName, studentCode: student.StudentCode,
        currentSemester, actualSemester: student.ActualSemester ?? null, ojtSemesterId: target, academic, academicProgress: progress }, plan);
    }
    const aliasMap = new Map<number, number>(source.aliases.map(alias => [alias.SourceCourseID, alias.TargetCourseID]));
    const canonicalCourseId = (courseId: number) => {
      const seen = new Set<number>();
      while (aliasMap.has(courseId)) {
        if (seen.has(courseId)) return -1;
        seen.add(courseId);
        courseId = aliasMap.get(courseId)!;
      }
      return courseId;
    };
    const excludedOjtCourseIds = new Set(progress.requirements
      .filter((requirement: Row) => requirement.excludedFromOjtCredits)
      .flatMap((requirement: Row) => [requirement.courseId, requirement.matchedCourseId, ...requirement.choices])
      .filter((courseId: unknown): courseId is number => typeof courseId === 'number')
      .map(canonicalCourseId));
    const courseResults = source.attempts.map(item => ({ ...item,
      excludedFromOjtCredits: excludedOjtCourseIds.has(canonicalCourseId(item.courseId)),
      periodStartDate: item.periodStartDate instanceof Date
      ? `${item.periodStartDate.getFullYear()}-${String(item.periodStartDate.getMonth()+1).padStart(2,'0')}-${String(item.periodStartDate.getDate()).padStart(2,'0')}`
      : item.periodStartDate }));
    // The student transcript displays a weighted average of stored ten-point scores.
    const displayProgress = progressFromData({ ...source, policy: { GpaScale: 10 } }, false, false);
    return { period, currentSemester, actualSemester: historical ? null : student.ActualSemester ?? null, historical, cutoff,
      academic: { ...academic, academicProgress: displayProgress, gpa: displayProgress.gpa,
        gpaScale: displayProgress.gpaScale, issues: displayProgress.issues,
        academicWarning: historical ? null : academic.academicWarning,
        earlyWarning: historical ? null : academic.earlyWarning }, assessment, courseResults,
      basis: historical ? 'STORED_GRADES_THROUGH_PERIOD_CURRENT_CURRICULUM' : 'CURRENT_STORED_ACADEMIC_DATA',
      note: historical && period?.hasOjtEnrollment
        ? 'Học kỳ này có bản ghi OJT202 đang học.'
        : historical
        ? 'Tiến độ và bảng điểm kỳ cũ được tính lại từ dữ liệu đang lưu theo khung hiện hành. Đánh giá rủi ro và lộ trình đề xuất luôn sử dụng học kỳ đang học.'
        : 'Tín chỉ, điều kiện, rủi ro và lộ trình được tính từ dữ liệu học vụ mới nhất và kỳ cao nhất có ít nhất hai môn khác nhau trong lịch sử học vụ.' };
  });
}
