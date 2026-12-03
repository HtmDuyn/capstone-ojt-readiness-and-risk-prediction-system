import type { RequestHandler } from 'express';
import { list,resultCsv } from '../../../modules/ojt-results/results/result.service';
import { enumValue,positiveId } from '../../../shared/validation/primitives';

export const getOjtResults: RequestHandler = async (req, res, next) => {
  try { res.json({ success: true, data: await list(req.query, undefined, false, undefined, undefined, req.user!.roleCode === 'ACADEMIC') }); }
  catch (error) { next(error); }
};

export const getOjtSemestersIdResultsExport: RequestHandler = async (req, res, next) => {
  try {
    const format = enumValue(req.query.format ?? 'csv', ['csv', 'json', 'pdf'], 'format');
    const data = await list(req.query, positiveId(req.params.id), true, undefined, undefined, req.user!.roleCode === 'ACADEMIC');
    if (format === 'json') { res.json({ success: true, data }); return; }
    if (format === 'pdf') {
      const { resultPdf } = await import('../../../modules/ojt-results/results/result.pdf.js');
      const semesterId = positiveId(req.params.id);
      const pdf = await resultPdf(data.items, semesterId);
      res.setHeader('Content-Disposition', `attachment; filename="ojt-results-${semesterId}.pdf"`);
      res.type('application/pdf').send(pdf);
      return;
    }
    res.setHeader('Content-Disposition', `attachment; filename="ojt-results-${positiveId(req.params.id)}.csv"`);
    res.type('text/csv; charset=utf-8').send(resultCsv(data.items));
  } catch (error) { next(error); }
};
