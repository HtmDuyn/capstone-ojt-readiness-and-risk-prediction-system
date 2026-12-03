import { Router } from 'express';
import coordinationRoutes from './routes/coordination.routes';
import recruitmentRoutes from './routes/recruitment.routes';
import resultRoutes from './routes/result.routes';
import registrationRoutes from './routes/registration.routes';
import enterpriseImportRoutes from './routes/enterprise-import.routes';

const router = Router();
router.use(coordinationRoutes);
router.use('/recruitment', recruitmentRoutes);
router.use(resultRoutes);
router.use(registrationRoutes);
router.use(enterpriseImportRoutes);

export default router;
