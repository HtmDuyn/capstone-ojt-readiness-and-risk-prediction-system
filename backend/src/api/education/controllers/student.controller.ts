import type { RequestHandler } from 'express';
import { patchResult } from '../../../modules/students/course-results/course-result.service';
import { importHistory } from '../../../modules/students/imports/academic-import.service';
import { studentOverview } from '../../../modules/students/profiles/student-overview.service';
import { listStudentProgress,listStudents,patchStudent } from '../../../modules/students/profiles/student.service';
import { getAcademicProgressSummaries } from '../../../modules/students/progress/academic-progress-cache.service';
import { positiveId } from '../../../shared/validation/primitives';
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
