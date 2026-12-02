import { Router } from 'express';
import coordinationRoutes from './routes/coordination.routes';
import recruitmentRoutes from './routes/recruitment.routes';
import resultRoutes from './routes/result.routes';
import registrationRoutes from './routes/registration.routes';

const router = Router();
router.use(coordinationRoutes);
router.use('/recruitment', recruitmentRoutes);
router.use(resultRoutes);
router.use(registrationRoutes);

export default router;
