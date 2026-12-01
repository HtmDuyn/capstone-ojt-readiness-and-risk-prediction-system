import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { listCurriculum, getCurriculum } from '../controllers/curriculum.controller';

const router = Router();
const staff = [authenticate, authorizeRoles('ADMIN', 'ACADEMIC')];
for (const kind of ['majors', 'courses', 'curricula'] as const) {
  router.get(`/${kind}`, ...staff, listCurriculum(kind));
}
router.get('/curricula/:id', ...staff, getCurriculum);
export default router;
