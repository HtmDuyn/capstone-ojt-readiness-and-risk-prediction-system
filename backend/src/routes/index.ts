import qhdnRoutes from '../api/qhdn/qhdn.routes';
import enterpriseRoutes from '../api/enterprise/enterprise.routes';
import adminRoutes from '../api/admin/admin.routes';
import educationRoutes from '../api/education/education.routes';
import { studentPortalRoutes, studentResourceRoutes } from '../api/student/student.routes';
import { Router } from "express";
import { academicJsonRequests } from '../shared/academic-api-contract';
import importRoutes from '../modules/imports/import.routes';

import authRoutes from "../modules/auth/auth.routes";
import accountRoutes from "../modules/accounts/account.routes";
import { requireNoBody } from '../middleware/json-body';
const router = Router();
router.use((req, res, next) => req.method === 'GET' ? requireNoBody(req, res, next) : next());
router.use(studentPortalRoutes);
router.use(academicJsonRequests);
router.use(educationRoutes);
router.use(adminRoutes);
router.use(qhdnRoutes);
router.use(enterpriseRoutes);
router.use(studentResourceRoutes);
router.use('/imports', importRoutes);

/*
 * ==========================
 * AUTH
 * ==========================
 */
router.use(
  "/auth",
  authRoutes,
);

/*
 * ==========================
 * ACCOUNTS
 * ==========================
 */
router.use(
  "/accounts",
  accountRoutes,
);

export default router;
