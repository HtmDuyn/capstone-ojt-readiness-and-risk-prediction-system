import { positiveId } from '../../../modules/curriculum/curriculum.validation';
import { listCurriculumCatalog, readCurriculumDetail } from '../../../modules/curriculum/curriculum-read.service';
import { respond } from './response';

export const listCurriculum = (kind: 'majors' | 'courses' | 'curricula') => respond(req => listCurriculumCatalog(kind, req.query));
export const getCurriculum = respond(req => readCurriculumDetail(positiveId(req.params.id)));
