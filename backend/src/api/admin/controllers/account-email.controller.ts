import type { RequestHandler } from 'express';
import { resendFailedAccountEmail } from '../../../modules/accounts/email/account-email.service';

export const resendAccountEmail: RequestHandler = async (req, res, next) => {
  try { res.json({ success: true, ...await resendFailedAccountEmail(req.body, req.query) }); }
  catch (error) { next(error); }
};
