import { postOjtResultsPublish, getOjtResults, getOjtSemestersIdResultsExport } from '../controllers/result.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

const router=Router();
const read=[authenticate,authorizeRoles('ADMIN','OJT_COORD','ACADEMIC')];

router.post('/ojt-results/publish',authenticate,authorizeRoles('ADMIN','OJT_COORD'),postOjtResultsPublish);
router.get('/ojt-results',...read,getOjtResults);
router.get('/ojt-semesters/:id/results/export',...read,getOjtSemestersIdResultsExport);
export default router;
