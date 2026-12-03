import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { getStudentsIdCv, getJobApplications, getStudentsId, getInternshipTasks } from '../controllers/student-resource.controller';

const router = Router();
router.get('/students/:id/cv', authenticate, authorizeRoles('ADMIN', 'ACADEMIC', 'OJT_COORD', 'STUDENT'), getStudentsIdCv);
router.get('/job-applications', authenticate, authorizeRoles('ADMIN', 'OJT_COORD', 'STUDENT'), getJobApplications);
router.get('/students/:id', authenticate, authorizeRoles('ADMIN', 'ACADEMIC', 'STUDENT'), getStudentsId);
router.get('/internship-tasks', authenticate, authorizeRoles('ENTERPRISE', 'OJT_COORD', 'ADMIN'), getInternshipTasks);

export default router;
