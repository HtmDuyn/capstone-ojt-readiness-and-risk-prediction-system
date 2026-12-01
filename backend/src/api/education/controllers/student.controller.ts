import type { RequestHandler } from 'express';
import { positiveId } from '../../../modules/students/student.validation';
import { listStudents, listStudentProgress, patchStudent, patchResult } from '../../../modules/students/student.service';
import { studentOverview } from '../../../modules/students/student-overview.service';
import { getAcademicProgressSummaries } from '../../../modules/students/academic-progress-cache.service';
import { importHistory } from '../../../modules/students/academic-import.service';
import { respond } from './response';

export const getStudentProgress = respond(req => listStudentProgress(req.query));
export const getStudents = respond(req => listStudents(req.query));
export const getStudentOverview = respond(req => studentOverview(req.query));
export const updateStudent = respond(req => patchStudent(positiveId(req.params.id), req.body, req.user!.userId));
export const updateCourseResult = respond(req => patchResult(positiveId(req.params.id), req.body, req.user!.userId));
export const getImportHistory = respond(req => importHistory(req.query));

export const getGpaSummaries: RequestHandler = async (req, res, next) => {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  res.once('close', cancel);
  try {
    const data = await getAcademicProgressSummaries(req.query.ids, controller.signal);
    if (!controller.signal.aborted) res.json({ success: true, data });
  } catch (error) {
    if (!controller.signal.aborted) next(error);
  } finally {
    res.off('close', cancel);
  }
};
