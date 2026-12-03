import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { resendAccountEmail } from '../controllers/account-email.controller';

const router = Router();
router.post('/imports/emails/resend', authenticate, authorizeRoles('ADMIN'), resendAccountEmail);

export default router;
