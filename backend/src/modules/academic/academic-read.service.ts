import { listRecords, findRecordRow, resources, type Resource, type AcademicListFilter } from './academic.repository';
import { asApi } from './academic.mapper';
import { academicError, pageInput, positiveId } from './academic.schema';
import { enrichListRowsFromDatabase } from '../list-context/list-context.repository';
import type { PoolClient } from 'pg';

export { resources };
export type { Resource };

export async function findRecord(client: PoolClient, resource: Resource, id: number, lock = true) {
  const row = await findRecordRow(client, resource, id, lock);
  if (!row) throw academicError(`${resource} record not found.`, 404, 'ACADEMIC_RECORD_NOT_FOUND');
  return asApi(resource, row);
}

export async function listAcademicRecords(resource: Resource, params: Record<string, unknown>, forCoordinator: boolean) {
  const page = pageInput(params);
  const allowed = ['page', 'limit', 'search', 'status', ...(resource === 'academic-periods' ? ['academicYearId', 'kind', 'academicPeriodId'] : [])];
  for (const key of Object.keys(params)) if (!allowed.includes(key)) throw academicError(`Unknown query parameter: ${key}.`);
  const filter: AcademicListFilter = {
    search: page.search,
    status: page.status,
    limit: page.limit,
    offset: page.offset,
    allRecords: Object.keys(params).length === 0,
    forCoordinator,
  };
  if (params.academicYearId !== undefined) filter.academicYearId = positiveId(params.academicYearId, 'academicYearId');
  if (params.academicPeriodId !== undefined) filter.academicPeriodId = positiveId(params.academicPeriodId, 'academicPeriodId');
  if (params.kind !== undefined) {
    if (params.kind !== 'SEMESTER' && params.kind !== 'BLOCK3') throw academicError('kind must be SEMESTER or BLOCK3.');
    filter.kind = params.kind;
  }
  const rows = await listRecords(resource, filter);
  const items = rows.items.map(row => asApi(resource,
    resource === 'academic-periods' && forCoordinator ? { ...row, Status: row.CalendarStatus } : row));
  return {
    items: await enrichListRowsFromDatabase(items),
    page: page.page,
    limit: filter.allRecords ? Math.max(1, rows.total) : page.limit,
    total: rows.total,
  };
}
