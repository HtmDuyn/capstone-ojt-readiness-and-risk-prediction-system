import type { Request, RequestHandler } from 'express';
import { positiveId, enumValue } from '../../../modules/students/student.validation';
import { assessmentWindows, createAssessment, updateAssessment, semesters } from '../../../modules/academic/rest-resource.service';
import { createImportRequest, commitImportRequest, importRequests } from '../../../modules/imports/import-request.service';
import { alerts, courseDemand, csvReport } from '../../../modules/academic-reporting/report-read.service';
import { retakeClassProposals } from '../../../modules/academic-reporting/retake-class.service';
import { getGradingCriteria, saveGradingCriteria } from '../../../modules/academic/grading-criteria.service';
import { respond } from './response';

const actor = (req: Request) => ({ userId: req.user!.userId, roleCode: req.user!.roleCode! });

export const getAssessmentWindows = respond(req => assessmentWindows(req.query));
export const postAssessmentWindow = respond(req => createAssessment(req.body, actor(req)), 201);
export const patchAssessmentWindow = respond(req => updateAssessment(req.body, actor(req)));
export const getSemesters = respond(req => semesters(req.query));
export const getCriteria = respond(req => getGradingCriteria(req.query));
export const putCriteria = respond(req => saveGradingCriteria(req.body, actor(req)), 201);

type ImportKind = 'STUDENT' | 'CURRICULUM';
export const listImports = (kind: ImportKind) => respond(req => importRequests(kind, req.query, actor(req)));
export const getImport = (kind: ImportKind) => respond(req => importRequests(kind, req.query, actor(req), positiveId(req.params.id)));
export const postImport = (kind: ImportKind) => respond(req => createImportRequest(kind, req.body, actor(req)), 201);
export const patchImport = (kind: ImportKind) => respond(req => commitImportRequest(kind, req.body, actor(req)));

export const getAlerts = respond(req => alerts(req.query));
export const getCourseDemand = respond(req => courseDemand(req.query));
export const getRetakeProposals = respond(req => retakeClassProposals(req.query));
export const exportCourseDemand: RequestHandler = async (req, res, next) => {
  try {
    const format = enumValue(req.query.format ?? 'csv', ['csv', 'json'], 'format');
    const data = await courseDemand(req.query, true);
    if (format === 'json') {
      res.json({ success: true, data });
      return;
    }
    res.setHeader('Content-Disposition', 'attachment; filename="academic-course-demand.csv"');
    res.type('text/csv; charset=utf-8').send(csvReport(data));
  } catch (error) {
    next(error);
  }
};
