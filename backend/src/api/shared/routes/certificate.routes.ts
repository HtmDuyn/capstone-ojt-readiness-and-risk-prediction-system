import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { getOjtCertificatesIdFile } from '../controllers/certificate.controller';

const router = Router();
router.get('/ojt-certificates/:id/file', authenticate, authorizeRoles('STUDENT', 'ENTERPRISE', 'OJT_COORD', 'ADMIN'), getOjtCertificatesIdFile);

export default router;
