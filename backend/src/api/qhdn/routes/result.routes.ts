import { postOjtResultsPublish } from '../controllers/result.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

const router=Router();
router.post('/ojt-results/publish',authenticate,authorizeRoles('ADMIN','OJT_COORD'),postOjtResultsPublish);
export default router;
