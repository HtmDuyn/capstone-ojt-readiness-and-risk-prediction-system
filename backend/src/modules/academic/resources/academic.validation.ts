import { inputError as academicError } from '../../../shared/errors';
import { positiveId,requiredText } from '../../../shared/validation/primitives';

export function statusInput(value: unknown, defaultValue = 'PLANNED'): string {
  const status = value === undefined ? defaultValue : value;
  if (typeof status !== 'string' || !['PLANNED','ACTIVE','CLOSED','ARCHIVED'].includes(status)) throw academicError('status must be PLANNED, ACTIVE, CLOSED or ARCHIVED.');
  return status;
}

export function pageInput(q: Record<string, unknown>) {
  const page = q.page === undefined ? 1 : positiveId(q.page, 'page');
  const limit = q.limit === undefined ? 20 : positiveId(q.limit, 'limit');
  if (limit > 100 || (page - 1) * limit > 2147483647) throw academicError('Pagination exceeds allowed range (limit <= 100).');
  const search = q.search === undefined ? null : requiredText(q.search, 'search', 100);
  const status = q.status === undefined ? null : statusInput(q.status);
  return { page, limit, offset: (page - 1) * limit, search, status };
}

