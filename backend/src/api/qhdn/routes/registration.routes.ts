import { getOjtRegistrationWindows, postOjtRegistrationWindows, patchOjtRegistrationWindowsId, postOjtRegistrations, getOjtRegistrations } from '../controllers/registration.controller';
import { requireJsonBody } from '../../../middleware/json-body';

import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

const router=Router(),qhdn=[authenticate,authorizeRoles('ADMIN','OJT_COORD')];

router.get('/ojt-registration-windows',authenticate,authorizeRoles('ADMIN','OJT_COORD','STUDENT'),getOjtRegistrationWindows);
router.post('/ojt-registration-windows',...qhdn,postOjtRegistrationWindows);
router.patch('/ojt-registration-windows/:id',...qhdn,patchOjtRegistrationWindowsId);
router.post('/ojt-registrations',authenticate,authorizeRoles('ADMIN','STUDENT'),requireJsonBody,postOjtRegistrations);
router.get('/ojt-registrations',authenticate,authorizeRoles('ADMIN','OJT_COORD','STUDENT'),getOjtRegistrations);
export default router;
