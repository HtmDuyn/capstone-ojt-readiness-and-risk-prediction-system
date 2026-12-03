import type { Request,RequestHandler } from 'express';
import { listTasks } from '../../../modules/internship-tasks/task.service';
import { listApplications } from '../../../modules/students/applications/job-application.service';
import { readCV } from '../../../modules/students/cv/cv.service';
import { studentProfile } from '../../../modules/students/profiles/student-profile.service';
import { positiveId } from '../../../shared/validation/primitives';

const handle = (work: (req: Parameters<RequestHandler>[0]) => Promise<unknown>): RequestHandler =>
  async (req, res, next) => {
    try { res.json({ success: true, data: await work(req) }); }
    catch (error) { next(error); }
  };

const actor = (req: Request) => ({ userId: req.user!.userId, roleCode: req.user!.roleCode! });

export const getStudentsIdCv: RequestHandler = async (req, res, next) => {
  try {
    const file = await readCV(positiveId(req.params.id), actor(req), req.query.cvFileId === undefined ? undefined : positiveId(req.query.cvFileId, 'cvFileId'));
    res.setHeader('Content-Type', file.MimeType);
    res.setHeader('Content-Disposition', `attachment; filename="cv.pdf"; filename*=UTF-8''${encodeURIComponent(file.FileName).replace(/'/g, '%27')}`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.Content);
  } catch (error) { next(error); }
};

export const getJobApplications = handle(req => listApplications(req.query, actor(req)));

export const getStudentsId = handle(req => studentProfile(positiveId(req.params.id), req.query, actor(req)));

export const getInternshipTasks = handle(req => listTasks(req.query, actor(req)));
