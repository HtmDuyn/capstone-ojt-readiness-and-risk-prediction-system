import type { RequestHandler } from 'express';
import { accountNotifications,readAccountNotification } from '../../../modules/accounts/notifications/notification.service';
import { positiveId } from '../../../shared/validation/primitives';

export const listAccountNotifications: RequestHandler = async (req, res, next) => {
  try { res.json({ success: true, data: await accountNotifications(req.query, req.user!.userId) }); }
  catch (error) { next(error); }
};

export const markAccountNotificationRead: RequestHandler = async (req, res, next) => {
  try { res.json({ success: true, data: await readAccountNotification(positiveId(req.params.id), req.body, req.user!.userId) }); }
  catch (error) { next(error); }
};
