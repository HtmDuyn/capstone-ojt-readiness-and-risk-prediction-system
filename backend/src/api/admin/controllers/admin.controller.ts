import type { RequestHandler } from 'express';
import { saveCompany } from '../../../modules/admin-operations/catalog.service';
import { auditLogs } from '../../../modules/admin-operations/monitoring.service';
import { systemDashboard } from '../../../modules/admin-operations/reporting.service';
import { DEFAULT_WEIGHTS, validateWeights } from '../../../modules/student-portal/job-matching/matching-policy';
import { readMatchingWeights, saveMatchingWeights } from '../../../modules/student-portal/job-matching/matching-settings.repository';
import { inputError as invalid } from '../../../shared/errors';
import { geminiConfigurationSummary } from '../../../shared/gemini';
import { positiveId } from '../../../shared/validation/primitives';

const handle = (work: (req: Parameters<RequestHandler>[0]) => Promise<unknown>): RequestHandler =>
  async (req, res, next) => {
    try {
      res.json({ success: true, data: await work(req) });
    } catch (error) {
      next(error);
    }
  };

const bodyWithoutQuery = (req: Parameters<RequestHandler>[0], message: string) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.query).length) {
    throw invalid(message);
  }
  return req.body as Record<string, unknown>;
};

export const getDashboard = handle(req => systemDashboard(bodyWithoutQuery(
  req, 'Provide dashboard filters in a JSON object body; query parameters are not accepted.',
)));

export const updateCompany = handle(req => saveCompany(req.body, req.user!.userId, positiveId(req.params.id)));

export const getAuditLogs = handle(req => auditLogs(bodyWithoutQuery(
  req, 'Provide audit log filters in a JSON object body; query parameters are not accepted.',
)));

export const getMatchingSettings = handle(async () => ({
  weights: await readMatchingWeights(),
  defaults: DEFAULT_WEIGHTS,
}));

export const getAiProviderSettings = handle(async () => geminiConfigurationSummary());

export const updateMatchingSettings = handle(async req => ({
  weights: await saveMatchingWeights(validateWeights(req.body), req.user!.userId),
  defaults: DEFAULT_WEIGHTS,
}));
