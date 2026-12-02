import { Router } from 'express';
import academicRoutes from './routes/academic.routes';
import restRoutes from './routes/rest.routes';
import curriculumRoutes from './routes/curriculum.routes';
import eligibilityRoutes from './routes/eligibility.routes';
import studentRoutes from './routes/student.routes';

const router = Router();
router.use(restRoutes);
router.use(academicRoutes);
router.use(studentRoutes);
router.use(curriculumRoutes);
router.use(eligibilityRoutes);
export default router;
