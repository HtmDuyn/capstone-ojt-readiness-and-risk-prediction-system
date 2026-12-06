import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { requireJsonBody } from '../../../middleware/json-body';
import { getDashboard, getAuditLogs, updateCompany, getAiProviderSettings, getMatchingSettings, updateMatchingSettings } from '../controllers/admin.controller';

const router = Router();
const admin = [authenticate, authorizeRoles('ADMIN')];
router.post('/admin/dashboard', ...admin, getDashboard);
router.patch('/companies/:id', ...admin, updateCompany);
router.post('/admin/audit-logs/list', ...admin, getAuditLogs);
router.get('/admin/ai-config/provider', ...admin, getAiProviderSettings);
router.get('/admin/ai-config/job-matching', ...admin, getMatchingSettings);
router.put('/admin/ai-config/job-matching', ...admin, requireJsonBody, updateMatchingSettings);
export default router;
