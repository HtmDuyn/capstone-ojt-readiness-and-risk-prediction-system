import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { previewEnterpriseImport, commitEnterpriseImport } from '../controllers/enterprise-import.controller';

const router = Router();
const importStaff = [authenticate, authorizeRoles('ADMIN', 'ACADEMIC', 'OJT_COORD')];
router.post('/imports/preview', ...importStaff, previewEnterpriseImport);
router.post('/imports/commit', ...importStaff, commitEnterpriseImport);

export default router;
