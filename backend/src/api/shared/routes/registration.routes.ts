import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { getOjtRegistrationWindows, getOjtRegistrations } from '../controllers/registration.controller';

const router = Router();
router.get('/ojt-registration-windows', authenticate, authorizeRoles('ADMIN', 'OJT_COORD', 'STUDENT'), getOjtRegistrationWindows);
router.get('/ojt-registrations', authenticate, authorizeRoles('ADMIN', 'OJT_COORD', 'STUDENT'), getOjtRegistrations);

export default router;
