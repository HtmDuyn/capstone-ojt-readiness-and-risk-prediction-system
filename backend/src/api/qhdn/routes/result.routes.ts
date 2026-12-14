import { getGradingAssignments, getGradingOverview, getGradingTargets, getGradingWindow, postOjtResultsPublish, putGradingExtension, putGradingWindow, putOfficialGradingSemester } from '../controllers/result.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

const router=Router();
const staff = [authenticate, authorizeRoles('ADMIN','OJT_COORD')];
router.post('/ojt-results/publish', ...staff, postOjtResultsPublish);
router.get('/qhdn/grading-deadlines/targets', ...staff, getGradingTargets);
router.get('/qhdn/grading-deadlines/:id/overview', ...staff, getGradingOverview);
router.get('/qhdn/grading-deadlines/:id', ...staff, getGradingWindow);
router.put('/qhdn/grading-deadlines/:id', ...staff, putGradingWindow);
router.put('/qhdn/grading-deadlines/:id/companies/:companyId', ...staff, putGradingExtension);
router.get('/qhdn/grading-deadlines/:id/companies/:companyId/assignments', ...staff, getGradingAssignments);
router.put('/qhdn/grading-assignments/:id/semester', ...staff, putOfficialGradingSemester);
export default router;
