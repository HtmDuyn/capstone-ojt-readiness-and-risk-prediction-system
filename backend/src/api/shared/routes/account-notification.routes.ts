import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { requireJsonBody } from '../../../middleware/json-body';
import { listAccountNotifications, markAccountNotificationRead } from '../controllers/account-notification.controller';

const router = Router();
router.get('/accounts/me/notifications', authenticate, listAccountNotifications);
router.patch('/accounts/me/notifications/:id', authenticate, requireJsonBody, markAccountNotificationRead);

export default router;
