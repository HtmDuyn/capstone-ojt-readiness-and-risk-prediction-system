import { Router } from 'express';
import portalRoutes from './routes/portal.routes';
import studentRoutes from './routes/student.routes';
import registrationRoutes from './routes/registration.routes';
import certificateRoutes from './routes/certificate.routes';

const router = Router();
// Specific /students/me actions precede routes with an :id parameter.
router.use(portalRoutes);
router.use(registrationRoutes);
router.use(certificateRoutes);
router.use(studentRoutes);

export default router;
