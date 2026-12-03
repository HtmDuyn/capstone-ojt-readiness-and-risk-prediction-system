import { Router } from 'express';
import enterpriseRoutes from './routes/enterprise.routes';
import certificateRoutes from './routes/certificate.routes';

const router = Router();
router.use('/enterprise', enterpriseRoutes);
router.use(certificateRoutes);

export default router;
