import { postStudentsMeCv, getStudentsIdCv, getJobApplications, getStudentsId, getInternshipTasks } from '../controllers/student.controller';

import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

import { receiveCV } from '../../../modules/students/cv.service';

const router=Router();
router.post('/students/me/cv',authenticate,authorizeRoles('STUDENT'),receiveCV,postStudentsMeCv);
router.get('/students/:id/cv',authenticate,authorizeRoles('ADMIN','ACADEMIC','OJT_COORD','STUDENT'),getStudentsIdCv);
const read=[authenticate,authorizeRoles('ADMIN','ACADEMIC','STUDENT')];

router.get('/job-applications',authenticate,authorizeRoles('ADMIN','OJT_COORD','STUDENT'),getJobApplications);
router.get('/students/:id',...read,getStudentsId);
router.get('/internship-tasks',authenticate,authorizeRoles('ENTERPRISE','OJT_COORD','ADMIN'),getInternshipTasks);

export default router;
