import { getInternshipsIdCertificate, putInternshipsIdCertificate } from '../controllers/certificate.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

import { receiveCertificate } from '../middleware/certificate-upload';

const router = Router();

router.get('/internships/:id/certificate', authenticate, authorizeRoles('ENTERPRISE','OJT_COORD','ADMIN'), getInternshipsIdCertificate);
router.put('/internships/:id/certificate', authenticate, authorizeRoles('OJT_COORD'), receiveCertificate, putInternshipsIdCertificate);
export default router;
