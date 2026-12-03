import { curriculumListFilters } from './curriculum-list.validation';
import { listCatalog } from './curriculum.repository';
import { readDetail } from './curriculum-record.service';

export const listCurriculumCatalog = (kind: 'majors' | 'courses' | 'curricula', params: Record<string, unknown>) =>
  listCatalog(kind, curriculumListFilters(kind, params));
export const readCurriculumDetail = (id: number) => readDetail(id);
