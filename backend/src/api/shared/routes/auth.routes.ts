import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { requireJsonBody } from '../../../middleware/json-body';
import { changeOwnPassword, forgotPassword, getCurrentUser, login, logout, resetPassword } from '../controllers/auth.controller';

const router = Router();

router.post('/forgot-password', requireJsonBody, forgotPassword);
router.post('/reset-password', requireJsonBody, resetPassword);
router.post('/change-password', authenticate, requireJsonBody, changeOwnPassword);

router.post('/login', requireJsonBody, login);
router.get('/me', authenticate, getCurrentUser);
router.post('/logout', authenticate, logout);

export default router;
