import type { AcademicProgressData } from '../../students/progress/academic-progress';

type Attempts = AcademicProgressData['attempts'];

export function inferActiveStudySemester(attempts: Attempts): number | null {
  let latestTerm = -Infinity;
  let stage: number | null = null;
  for (const attempt of attempts) {
    if (attempt.status !== 'IN_PROGRESS' || !validSemester(attempt.semesterTaken)) continue;
    const date = attempt.periodStartDate ? Date.parse(String(attempt.periodStartDate)) : NaN;
    const term = Number.isFinite(date) ? date : -Infinity;
    if (term > latestTerm || (term === latestTerm && (stage === null || attempt.semesterTaken > stage))) {
      latestTerm = term;
      stage = attempt.semesterTaken;
    }
  }
  return stage;
}

export function validSemester(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 9;
}

// Repeated attempts for one course do not count as two subjects.
export function inferStudySemester(attempts: Attempts): number | null {
  const subjectsBySemester = new Map<number, Set<number>>();
  let latest: number | null = null;
  for (const { courseId, semesterTaken, status } of attempts) {
    if (!validSemester(semesterTaken) || !['IN_PROGRESS', 'PASSED', 'FAILED', 'RECOGNIZED'].includes(status)) continue;
    const subjects = subjectsBySemester.get(semesterTaken) ?? new Set<number>();
    subjects.add(courseId);
    subjectsBySemester.set(semesterTaken, subjects);
    if (subjects.size >= 2 && (latest === null || semesterTaken > latest)) latest = semesterTaken;
  }
  return latest;
}
