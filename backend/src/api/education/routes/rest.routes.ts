import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import {
  getAssessmentWindows, postAssessmentWindow, patchAssessmentWindow, getSemesters,
  getCriteria, putCriteria, listImports, getImport, postImport, patchImport,
  getAlerts, getCourseDemand, getRetakeProposals, exportCourseDemand,
} from '../controllers/rest.controller';

const router = Router();
const staff = [authenticate, authorizeRoles('ADMIN', 'ACADEMIC')];
router.get('/assessment-windows', ...staff, getAssessmentWindows);
router.post('/assessment-windows', ...staff, postAssessmentWindow);
router.patch('/assessment-windows', ...staff, patchAssessmentWindow);
router.get('/ojt-semesters', ...staff, getSemesters);
router.get('/ojt-grading-criteria', ...staff, getCriteria);
router.put('/ojt-grading-criteria', ...staff, putCriteria);
for (const [path, kind] of [['student-imports', 'STUDENT'], ['curriculum-imports', 'CURRICULUM']] as const) {
  router.get('/' + path, ...staff, listImports(kind));
  router.get('/' + path + '/:id', ...staff, getImport(kind));
  router.post('/' + path, ...staff, postImport(kind));
  router.patch('/' + path, ...staff, patchImport(kind));
}
router.get('/academic-alerts', ...staff, getAlerts);
router.get('/course-demands', ...staff, getCourseDemand);
router.get('/retake-class-proposals', ...staff, getRetakeProposals);
router.get('/course-demands/export', ...staff, exportCourseDemand);
export default router;
