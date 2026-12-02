import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { resources, type Resource } from '../services/academic-read.service';
import { getCalendar, putCalendar, listAcademicResource, createAcademicResource, patchAcademicResource } from '../controllers/academic.controller';

const router = Router();
const calendarStaff = [authenticate, authorizeRoles('ADMIN', 'ACADEMIC')];
router.get('/academic-years/:id/calendar', ...calendarStaff, getCalendar);
router.put('/academic-years/:id/calendar', ...calendarStaff, putCalendar);
for (const resource of Object.keys(resources) as Resource[]) {
  router.get(`/${resource}`, authenticate,
    resource === 'academic-periods' ? authorizeRoles('ADMIN', 'ACADEMIC', 'OJT_COORD') : authorizeRoles('ADMIN', 'ACADEMIC'),
    listAcademicResource(resource));
  router.post(`/${resource}`, ...calendarStaff, createAcademicResource(resource));
  if (resource !== 'academic-periods') {
    router.patch(`/${resource}/:id`, ...calendarStaff, patchAcademicResource(resource));
  }
}
export default router;
