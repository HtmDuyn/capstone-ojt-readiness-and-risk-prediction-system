import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorizeRoles } from '../../middleware/authorize';
import { getDashboard, getAuditLogs, updateCompany, getAiMatchingStatus, runAiMatchingTest, updateAiMatchingKey, updateAiMatchingWeights } from './controllers/admin.controller';
import { requireJsonBody } from '../../middleware/json-body';
import accountRoutes from './routes/account.routes';

const router=Router();
router.use(accountRoutes);
const admin=[authenticate,authorizeRoles('ADMIN')];
router.post('/admin/dashboard',...admin,getDashboard);
router.patch('/companies/:id',...admin,updateCompany);
router.post('/admin/audit-logs/list',...admin,getAuditLogs);
router.get('/admin/ai-matching',...admin,getAiMatchingStatus);
router.patch('/admin/ai-matching/key',...admin,requireJsonBody,updateAiMatchingKey);
router.patch('/admin/ai-matching/weights',...admin,requireJsonBody,updateAiMatchingWeights);
router.post('/admin/ai-matching/test',...admin,runAiMatchingTest);
export default router;
