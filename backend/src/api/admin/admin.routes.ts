import { Router } from 'express';
import accountRoutes from './routes/account.routes';
import accountEmailRoutes from './routes/account-email.routes';
import adminRoutes from './routes/admin.routes';

const router = Router();
router.use(accountRoutes);
router.use(accountEmailRoutes);
router.use(adminRoutes);
export default router;
