import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { requireJsonBody } from '../../../middleware/json-body';
import { postOjtRegistrations } from '../controllers/registration.controller';

const router = Router();
router.post('/ojt-registrations', authenticate, authorizeRoles('ADMIN', 'STUDENT'), requireJsonBody, postOjtRegistrations);

export default router;
