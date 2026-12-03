import type { Request,RequestHandler } from 'express';
import { listRegistrations } from '../../../modules/ojt-registration/registrations/registration.service';
import { listWindows } from '../../../modules/ojt-registration/windows/window.service';
import { studentWindows } from '../../../modules/students/registrations/registration-options.service';

const handle = (work: (req: Parameters<RequestHandler>[0]) => Promise<unknown>): RequestHandler =>
  async (req, res, next) => {
    try { res.json({ success: true, data: await work(req) }); }
    catch (error) { next(error); }
  };

const actor = (req: Request) => ({ userId: req.user!.userId, roleCode: req.user!.roleCode! });

export const getOjtRegistrationWindows = handle(req =>
  req.user!.roleCode === 'STUDENT'
    ? studentWindows('ojt', req.query, actor(req))
    : listWindows(req.query));

export const getOjtRegistrations = handle(req => listRegistrations(req.query, actor(req)));
