import { Router } from 'express';
import portalRoutes from './routes/portal.routes';
import taskAttachmentRoutes from './routes/task-attachment.routes';
import studentRoutes from './routes/student.routes';

export const studentPortalRoutes = Router();
studentPortalRoutes.use(portalRoutes);
studentPortalRoutes.use(taskAttachmentRoutes);

// Mount after education's specific /students/* endpoints. The resource router
// contains /students/:id, which would otherwise capture paths such as /students/overview.
export const studentResourceRoutes = Router();
studentResourceRoutes.use(studentRoutes);
