import type { RequestHandler } from 'express';
import { type Request } from 'express';
import { readTaskAttachment } from '../../../modules/student-portal/tasks/task-attachment.service';
import { taskSubmissions } from '../../../modules/student-portal/tasks/task.service';
import { inputError as invalid } from '../../../shared/errors';
import { positiveId } from '../../../shared/validation/primitives';

const actor = (req: Request) => ({ userId: req.user!.userId, roleCode: req.user!.roleCode! });

export const getInternshipTasksIdSubmissions: RequestHandler = async (req, res, next) => {
  try { res.json({ success: true, data: await taskSubmissions(positiveId(req.params.id), req.query, actor(req)) }); }
  catch (error) { next(error); }
};

export const getTaskSubmissionsIdFile: RequestHandler = async (req, res, next) => {
  try {
    if (Object.keys(req.query).length) throw invalid('API tải file không nhận query.');
    const file = await readTaskAttachment(positiveId(req.params.id), actor(req));
    res.setHeader('Content-Type', file.MimeType);
    res.setHeader('Content-Disposition', `attachment; filename="task-submission"; filename*=UTF-8''${encodeURIComponent(file.FileName).replace(/'/g, '%27')}`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.Content);
  } catch (error) { next(error); }
};
