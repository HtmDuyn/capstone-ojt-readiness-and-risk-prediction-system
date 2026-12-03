import { listCatalog, readDetail } from '../../../modules/curriculum/curriculum.repository';

export const listCurriculumCatalog = (kind: 'majors' | 'courses' | 'curricula', params: Record<string, unknown>) =>
  listCatalog(kind, params);
export const readCurriculumDetail = (id: number) => readDetail(id);
