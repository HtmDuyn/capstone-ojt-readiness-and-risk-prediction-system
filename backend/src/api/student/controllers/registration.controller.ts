import type { RequestHandler } from 'express';
import { submit } from '../../../modules/ojt-registration/registrations/registration.service';

export const postOjtRegistrations: RequestHandler = async (req, res, next) => {
  try { res.status(201).json({ success: true, data: await submit(req.body, { userId: req.user!.userId, roleCode: req.user!.roleCode! }) }); }
  catch (error) { next(error); }
};
