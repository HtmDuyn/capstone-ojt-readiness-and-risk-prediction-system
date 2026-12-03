import { Router } from 'express';
import registrationRoutes from './routes/registration.routes';
import resultRoutes from './routes/result.routes';
import certificateRoutes from './routes/certificate.routes';
import taskSubmissionRoutes from './routes/task-submission.routes';
import studentResourceRoutes from './routes/student-resource.routes';
import accountNotificationRoutes from './routes/account-notification.routes';
import authRoutes from './routes/auth.routes';
import accountRoutes from './routes/account.routes';

const router = Router();
router.use(registrationRoutes);
router.use(resultRoutes);
router.use(certificateRoutes);
router.use(taskSubmissionRoutes);
router.use(studentResourceRoutes);
router.use(accountNotificationRoutes);
router.use('/auth', authRoutes);
router.use('/accounts', accountRoutes);

export default router;
