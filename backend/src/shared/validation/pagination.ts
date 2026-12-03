import { inputError as academicError } from '../errors';
import { positiveId } from './primitives';

export function pagination(params: Record<string, unknown>, allowed: string[]) {
  for (const key of Object.keys(params)) if (!['page','limit',...allowed].includes(key)) throw academicError(`Unknown query parameter: ${key}.`);
  const page = params.page === undefined ? 1 : positiveId(params.page,'page');
  const limit = params.limit === undefined ? 20 : positiveId(params.limit,'limit');
  if (limit > 100) throw academicError('limit must not exceed 100.');
  return { page, limit, offset: (page-1)*limit };
}
