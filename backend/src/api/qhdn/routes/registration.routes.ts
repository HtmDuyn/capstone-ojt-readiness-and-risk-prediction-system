import { postOjtRegistrationWindows, patchOjtRegistrationWindowsId } from '../controllers/registration.controller';

import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

const router=Router(),qhdn=[authenticate,authorizeRoles('ADMIN','OJT_COORD')];

router.post('/ojt-registration-windows',...qhdn,postOjtRegistrationWindows);
router.patch('/ojt-registration-windows/:id',...qhdn,patchOjtRegistrationWindowsId);
export default router;
