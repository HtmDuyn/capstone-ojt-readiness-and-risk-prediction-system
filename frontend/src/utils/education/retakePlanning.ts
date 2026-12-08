import type { ReportPeriod } from '../../types/education/reporting.types';

const DAY_MS = 86_400_000;
const OPEN_STATUSES = new Set(['PLANNED', 'ACTIVE']);

export const vietnamPlanningDate = (now = new Date()) => now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

function dateOnly(value: string | null | undefined): string | null {
  const date = value?.slice(0, 10) ?? '';
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(timestamp)
    && new Date(timestamp).toISOString().slice(0, 10) === date ? date : null;
}

export interface RetakePlanningOption {
  semester: ReportPeriod;
  requestPeriodId: number;
  source: 'CONFIGURED' | 'CALCULATED';
  blockStartDate: string;
  blockEndDate: string;
}

export function getRetakePlanningOptions(periods: readonly ReportPeriod[], today = vietnamPlanningDate()) {
  const options: RetakePlanningOption[] = [];
  for (const semester of periods) {
    const start = dateOnly(semester.startDate), end = dateOnly(semester.endDate);
    if (semester.kind !== 'SEMESTER' || !OPEN_STATUSES.has(semester.status) || !start || !end || start > end || end < today) continue;
    const configured = periods.find(period => period.kind === 'BLOCK3' && period.parentPeriodId === semester.id);
    // A saved Block 3 is authoritative; do not replace a closed/invalid block with a calculated one.
    if (configured && (!OPEN_STATUSES.has(configured.status) || configured.academicYearId !== semester.academicYearId)) continue;
    const block10End = dateOnly(semester.block10EndDate);
    const day = (offset: number) => new Date(Date.parse(`${start}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);
    const afterBlock10 = (offset: number) => new Date(Date.parse(`${block10End}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);
    const blockStartDate = dateOnly(configured?.startDate ?? semester.blockCalendar?.block.startDate)
      ?? (configured ? null : block10End ? afterBlock10(1) : day(70));
    const blockEndDate = dateOnly(configured?.endDate ?? semester.blockCalendar?.block.endDate)
      ?? (configured ? null : block10End ? afterBlock10(21) : day(90));
    if (!blockStartDate || !blockEndDate || blockStartDate < start || blockEndDate > end || blockStartDate > blockEndDate || blockEndDate < today) continue;
    options.push({ semester, requestPeriodId: configured?.id ?? semester.id, source: configured ? 'CONFIGURED' : 'CALCULATED', blockStartDate, blockEndDate });
  }
  options.sort((a, b) => a.semester.startDate.localeCompare(b.semester.startDate) || a.semester.id - b.semester.id);
  const current = options.filter(option => option.semester.startDate.slice(0, 10) <= today && today <= option.blockStartDate)
    .sort((a, b) => b.semester.startDate.localeCompare(a.semester.startDate) || a.semester.id - b.semester.id)[0];
  const defaultOption = current ?? options.find(option => option.semester.startDate.slice(0, 10) > today) ?? null;
  return { options, defaultOption };
}
