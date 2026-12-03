import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { getOjtResults, getOjtSemestersIdResultsExport } from '../controllers/result.controller';

const router = Router();
const readers = [authenticate, authorizeRoles('ADMIN', 'OJT_COORD', 'ACADEMIC')];
router.get('/ojt-results', ...readers, getOjtResults);
router.get('/ojt-semesters/:id/results/export', ...readers, getOjtSemestersIdResultsExport);

export default router;
