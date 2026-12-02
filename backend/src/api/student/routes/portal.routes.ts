import { getStudentsMeRecruitmentAssignment, getStudentsMeStudyPeriods, getStudentsMeStudyOverview, postStudentsMeCvAnalyses, getStudentsMeMatchingProfile, patchStudentsMeMatchingProfile, postStudentsMeJobMatches, getStudentsMeOjtRiskAssessment, getStudentsMeNotifications, patchStudentsMeNotificationsId, getStudentsMeInternships, getStudentsMeTasks, getStudentsMeTasksIdSubmissions, postStudentsMeTasksIdSubmissions, getStudentsMeOpportunities, getStudentsMeDashboard, postJobApplications } from '../controllers/portal.controller';
import { Router } from 'express';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';
import { requireJsonBody } from '../../../middleware/json-body';

import { receiveTaskSubmission } from '../../../modules/student-portal/task-attachment.service';

const router = Router();
const own = [authenticate, authorizeRoles('STUDENT')];
const read = own;

// These routes precede /students/:id; "me" is resolved from the authenticated account.
router.get('/students/me/recruitment-assignment', ...read, getStudentsMeRecruitmentAssignment);
router.get('/students/me/study-periods', ...read, getStudentsMeStudyPeriods);
router.get('/students/me/study-overview', ...read, getStudentsMeStudyOverview);
router.post('/students/me/cv/analyses', ...own, requireJsonBody,
  postStudentsMeCvAnalyses);

router.get('/students/me/matching-profile', ...read, getStudentsMeMatchingProfile);

router.patch('/students/me/matching-profile', ...own, requireJsonBody,
  patchStudentsMeMatchingProfile);
router.post('/students/me/job-matches', ...own, requireJsonBody, postStudentsMeJobMatches);

router.get('/students/me/ojt-risk-assessment', ...read, getStudentsMeOjtRiskAssessment);
router.get('/students/me/notifications', ...read, getStudentsMeNotifications);
router.patch('/students/me/notifications/:id', ...own, requireJsonBody, patchStudentsMeNotificationsId);
router.get('/students/me/internships', ...read, getStudentsMeInternships);
router.get('/students/me/tasks', ...read, getStudentsMeTasks);
router.get('/students/me/tasks/:id/submissions', ...read, getStudentsMeTasksIdSubmissions);
router.post('/students/me/tasks/:id/submissions', ...own, receiveTaskSubmission, postStudentsMeTasksIdSubmissions);
router.get('/students/me/opportunities', ...read, getStudentsMeOpportunities);
router.get('/students/me/dashboard', ...read, getStudentsMeDashboard);
router.post('/job-applications', ...own, requireJsonBody, postJobApplications);

export default router;
