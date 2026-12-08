import { inputError } from '../../../shared/errors';

interface PlanningPeriod {
  status: string | null | undefined;
  startDate: string | null | undefined;
  endDate: string | null | undefined;
}

export function vietnamCalendarDay(now = new Date()) {
  return now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function validDateOnly(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

// The Block 3 start date determines the UI default, not whether staff can
// explicitly view the current semester. Its final day remains inclusive.
export function validateRetakePlanningWindow(semester: PlanningPeriod, block: PlanningPeriod, today = vietnamCalendarDay()) {
  if (!validDateOnly(semester.startDate) || !validDateOnly(semester.endDate)
    || !validDateOnly(block.startDate) || !validDateOnly(block.endDate) || !validDateOnly(today)
    || semester.endDate < semester.startDate || block.endDate < block.startDate) {
    throw inputError('Semester or Block 3 dates need review.', 409, 'BLOCK_DATES_INVALID');
  }
  if (!['PLANNED', 'ACTIVE'].includes(semester.status ?? '') || semester.endDate < today) {
    throw inputError('Select a current or upcoming semester open for planning.', 409, 'SEMESTER_NOT_OPEN_FOR_PLANNING');
  }
  if (!['PLANNED', 'ACTIVE'].includes(block.status ?? '')) {
    throw inputError('Select a planned or active Block 3.', 409, 'BLOCK_NOT_OPEN_FOR_PLANNING');
  }
  if (block.startDate < semester.startDate || block.endDate > semester.endDate) {
    throw inputError('Block 3 must be within its parent semester.', 409, 'BLOCK_OUTSIDE_PARENT_SEMESTER');
  }
  if (block.endDate < today) {
    throw inputError('Select a Block 3 that has not ended.', 409, 'BLOCK_ALREADY_ENDED');
  }
}
