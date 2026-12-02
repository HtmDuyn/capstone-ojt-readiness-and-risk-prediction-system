import { getInternshipsIdCertificate, putInternshipsIdCertificate, getStudentsMeOjtCertificates, getOjtCertificatesIdFile } from '../controllers/certificate.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';

import { receiveCertificate } from '../../../modules/ojt-results/certificate.service';

const router = Router();

const staff = [authenticate, authorizeRoles('ENTERPRISE','OJT_COORD','ADMIN')];
router.get('/internships/:id/certificate', ...staff, getInternshipsIdCertificate);
router.put('/internships/:id/certificate', ...staff, receiveCertificate, putInternshipsIdCertificate);
router.get('/students/me/ojt-certificates', authenticate, authorizeRoles('STUDENT'), getStudentsMeOjtCertificates);
router.get('/ojt-certificates/:id/file', authenticate, authorizeRoles('STUDENT','ENTERPRISE','OJT_COORD','ADMIN'), getOjtCertificatesIdFile);
export default router;
