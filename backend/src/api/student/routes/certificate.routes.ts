import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { getStudentsMeOjtCertificates } from '../controllers/certificate.controller';

const router = Router();
router.get('/students/me/ojt-certificates', authenticate, authorizeRoles('STUDENT'), getStudentsMeOjtCertificates);

export default router;
