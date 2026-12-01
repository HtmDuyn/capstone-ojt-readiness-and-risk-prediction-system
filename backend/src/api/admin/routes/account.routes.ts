import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { getRoles, listAccounts, createAccount, updateAccountById, resetAccountPassword } from '../controllers/account.controller';

const router = Router();
const admin = [authenticate, authorizeRoles('ADMIN')];
router.get('/accounts/roles', ...admin, getRoles);
router.get('/accounts', ...admin, listAccounts);
router.post('/accounts', ...admin, createAccount);
router.patch('/accounts/update', ...admin, updateAccountById);
router.post('/auth/users/password-reset', ...admin, resetAccountPassword);
export default router;
