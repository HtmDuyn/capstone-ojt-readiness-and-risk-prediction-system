import { getInternshipsIdCertificate, putInternshipsIdCertificate } from '../controllers/certificate.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

import { receiveCertificate } from '../middleware/certificate-upload';

const router = Router();

const staff = [authenticate, authorizeRoles('ENTERPRISE','OJT_COORD','ADMIN')];
router.get('/internships/:id/certificate', ...staff, getInternshipsIdCertificate);
router.put('/internships/:id/certificate', ...staff, receiveCertificate, putInternshipsIdCertificate);
export default router;
