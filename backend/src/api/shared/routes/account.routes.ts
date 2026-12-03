import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { requireJsonBody } from '../../../middleware/json-body';
import { updateMyProfile } from '../controllers/account.controller';

const router = Router();
router.patch('/me/profile', authenticate, authorizeRoles('ADMIN', 'ACADEMIC', 'OJT_COORD', 'ENTERPRISE', 'STUDENT'), requireJsonBody, updateMyProfile);
export default router;
