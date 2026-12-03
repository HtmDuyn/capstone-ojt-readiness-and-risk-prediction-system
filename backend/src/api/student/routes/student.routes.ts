import { postStudentsMeCv } from '../controllers/student.controller';

import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

import { receiveCV } from '../middleware/cv-upload';

const router=Router();
router.post('/students/me/cv',authenticate,authorizeRoles('STUDENT'),receiveCV,postStudentsMeCv);

export default router;
