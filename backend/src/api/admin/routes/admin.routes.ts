import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { getDashboard, getAuditLogs, updateCompany } from '../controllers/admin.controller';

const router = Router();
const admin = [authenticate, authorizeRoles('ADMIN')];
router.post('/admin/dashboard', ...admin, getDashboard);
router.patch('/companies/:id', ...admin, updateCompany);
router.post('/admin/audit-logs/list', ...admin, getAuditLogs);
export default router;
