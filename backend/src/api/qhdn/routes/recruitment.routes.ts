import { patchWindowsIdSchedule, deleteWindowsId, postWindows, getWindows, postWindowsIdFinalize, patchWindowsId } from '../controllers/recruitment.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

const router=Router(),staff=[authenticate,authorizeRoles('ADMIN','OJT_COORD')];

const qhdn=[authenticate,authorizeRoles('OJT_COORD')];
router.patch('/windows/:id/schedule',...qhdn,patchWindowsIdSchedule);
router.delete('/windows/:id',...qhdn,deleteWindowsId);
router.post('/windows',...staff,postWindows);
router.get('/windows',...staff,getWindows);
router.post('/windows/:id/finalize',...staff,postWindowsIdFinalize);
router.patch('/windows/:id',...staff,patchWindowsId);
export default router;
