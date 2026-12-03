import qhdnRoutes from '../api/qhdn/qhdn.routes';
import enterpriseRoutes from '../api/enterprise/enterprise.routes';
import adminRoutes from '../api/admin/admin.routes';
import educationRoutes from '../api/education/education.routes';
import sharedRoutes from '../api/shared/shared.routes';
import studentRoutes from '../api/student/student.routes';
import { Router } from "express";
import { academicJsonRequests } from '../middleware/academic-api-contract';

import { requireNoBody } from '../middleware/json-body';
const router = Router();
router.use((req, res, next) => req.method === 'GET' ? requireNoBody(req, res, next) : next());
router.use(academicJsonRequests);
router.use(studentRoutes);
router.use(educationRoutes);
router.use(sharedRoutes);
router.use(adminRoutes);
router.use(qhdnRoutes);
router.use(enterpriseRoutes);

export default router;
