import { listCurriculumCatalog,readCurriculumDetail } from '../../../modules/curriculum/catalog/catalog.service';
import { positiveId } from '../../../modules/curriculum/structure/curriculum.validation';
import { respond } from './response';

export const listCurriculum = (kind: 'majors' | 'courses' | 'curricula') => respond(req => listCurriculumCatalog(kind, req.query));

export const getCurriculum = respond(req => readCurriculumDetail(positiveId(req.params.id)));
