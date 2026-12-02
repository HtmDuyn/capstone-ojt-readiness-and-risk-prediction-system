import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import {
  getStudentProgress, getStudents, getStudentOverview, getGpaSummaries,
  updateStudent, updateCourseResult, getImportHistory,
} from '../controllers/student.controller';

const router = Router();
const staff = [authenticate, authorizeRoles('ADMIN', 'ACADEMIC')];
router.get('/students/progress', ...staff, getStudentProgress);
router.get('/students', ...staff, getStudents);
router.get('/students/overview', ...staff, getStudentOverview);
router.get('/students/gpa-summaries', ...staff, getGpaSummaries);
router.patch('/students/:id', ...staff, updateStudent);
router.patch('/course-results/:id', ...staff, updateCourseResult);
router.get('/academic-imports', ...staff, getImportHistory);
export default router;
