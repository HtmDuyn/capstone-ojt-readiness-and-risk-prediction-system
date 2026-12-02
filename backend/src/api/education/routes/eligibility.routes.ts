import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { requireJsonBody } from '../../../middleware/json-body';
import { getEligibilityResults, runEligibilityAssessment } from '../controllers/eligibility.controller';

const router = Router();
const staff = [authenticate, authorizeRoles('ADMIN', 'ACADEMIC')];
router.get('/ojt-eligibility-results', ...staff, getEligibilityResults);
router.post('/ojt-eligibility-results', ...staff, requireJsonBody, runEligibilityAssessment);
export default router;
