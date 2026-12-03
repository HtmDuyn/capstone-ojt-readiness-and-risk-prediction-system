import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { periodBounds } from '../../academic/calendar/pathway.service';
import type { Row } from '../recruitment.repository';
import * as recruitmentRepo from '../recruitment.repository';
import { scheduleFieldError } from '../schedules/schedule-policy';

export function assertRecruitmentPeriodActive(period: Row) {
  if (period.Kind !== 'SEMESTER' || period.CalendarStatus !== 'ACTIVE') {
    throw invalid('Chỉ thao tác lịch tuyển dụng trong học kỳ chính đang diễn ra.', 409, 'RECRUITMENT_PERIOD_NOT_ACTIVE');
  }
}

export function assertRoundWithinSemester(period: Row, start: Date, end: Date) {
  const bounds = periodBounds(period);
  if (start < bounds.start) throw scheduleFieldError('postingStartsAt', 'Đợt tuyển dụng không được bắt đầu trước ngày bắt đầu học kỳ.');
  if (end > bounds.end) throw scheduleFieldError('resultsEndsAt', 'Đợt tuyển dụng không được kết thúc sau ngày kết thúc học kỳ.');
}

// Half-open intervals allow one round to begin exactly when another ends.
// The caller holds academicTransaction's calendar lock, including on creation.
export async function assertNoRoundOverlap(c: PoolClient, periodId: number, semesterId: number, start: Date, end: Date, excludeId: number | null = null) {
  const conflict = await recruitmentRepo.overlappingRound(c,periodId,semesterId,start,end,excludeId);
  if (conflict) throw scheduleFieldError('postingStartsAt', `Lịch tuyển dụng trùng với đợt “${conflict.Name}”. Chọn khoảng thời gian khác.`, 409, 'RECRUITMENT_WINDOW_CONFLICT');
}

export async function requireMultiRoundSchema(c: PoolClient) {
  if (!(await recruitmentRepo.multiRoundSchemaReady(c))) {
    throw invalid('Cơ sở dữ liệu chưa có quy tắc nhiều đợt tuyển dụng. Hãy dựng lại từ db/database.', 503, 'RECRUITMENT_MULTI_ROUND_MIGRATION_REQUIRED');
  }
}
