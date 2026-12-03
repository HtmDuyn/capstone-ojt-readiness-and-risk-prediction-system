import type { RequestHandler } from 'express';
import { positiveId, invalid, inputObject, requiredText } from '../../../modules/students/student.validation';
import { saveCompany } from '../services/catalog.service';
import { auditLogs } from '../services/monitoring.service';
import { systemDashboard } from '../services/reporting.service';
import { rerankStatus } from '../../../modules/student-portal/cohere-rerank';
import { testAiMatching } from '../services/ai-matching.service';
import { saveCohereApiKey } from '../../../modules/student-portal/cohere-key';
import { saveMatchingWeights } from '../../../modules/student-portal/matching-weights';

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

const aiStatus = handle(() => rerankStatus());
export const getAiMatchingStatus: RequestHandler = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  return aiStatus(req, res, next);
};

export const updateAiMatchingKey = handle(async req => {
  const body = inputObject(req.body, ['apiKey']);
  const apiKey = requiredText(body.apiKey, 'apiKey', 512);
  if (!/^[\x21-\x7E]+$/.test(apiKey) || apiKey === process.env.COHERE_RERANK_MODEL?.trim())
    throw invalid('Nhập Cohere API key từ trang API Keys của Cohere.', 400, 'RERANK_KEY_INVALID');
  await saveCohereApiKey(apiKey, req.user!.userId);
  return rerankStatus();
});

export const runAiMatchingTest = handle(testAiMatching);
export const updateAiMatchingWeights = handle(req => saveMatchingWeights(req.body, req.user!.userId));
