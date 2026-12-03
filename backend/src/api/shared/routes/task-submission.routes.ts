import { getInternshipTasksIdSubmissions, getTaskSubmissionsIdFile } from '../controllers/task-submission.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

const router = Router();

const readers = [authenticate, authorizeRoles('STUDENT','ENTERPRISE','OJT_COORD','ADMIN')];
router.get('/internship-tasks/:id/submissions', ...readers, getInternshipTasksIdSubmissions);
router.get('/task-submissions/:id/file', ...readers, getTaskSubmissionsIdFile);
export default router;
