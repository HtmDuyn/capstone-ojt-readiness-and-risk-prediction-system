import { getProfile, patchProfile, getRecruitmentWindows, getRecruitmentPosts, postRecruitmentPosts, patchRecruitmentPostsId, postRecruitmentPostsIdPublish, deleteRecruitmentPostsId, deleteTasksId, postTasksBulk, getDashboardTasks, getDashboardCandidates, getCandidatePeriods, getCandidates, getCandidatesIdCv, postCandidatesAcceptancePreview, postCandidatesAcceptBulk, postCandidatesRejectBulk, patchCandidatesIdDecision, getInternships, getInternshipsGradingCriteria, postInternshipsEvaluationsBulk, putInternshipsIdEvaluation } from '../controllers/enterprise.controller';

import { Router } from 'express';
import { getGradingPeriods } from '../controllers/enterprise.controller';
import { authenticate } from '../../../middleware/authenticate';
import { authorizeRoles } from '../../../middleware/authorize';


const router = Router();
router.use(authenticate, authorizeRoles('ENTERPRISE'));

router.get('/profile',getProfile);
router.patch('/profile',patchProfile);
router.get('/recruitment/windows',getRecruitmentWindows);
router.get('/recruitment/posts',getRecruitmentPosts);
router.post('/recruitment/posts',postRecruitmentPosts);
router.patch('/recruitment/posts/:id',patchRecruitmentPostsId);
router.post('/recruitment/posts/:id/publish',postRecruitmentPostsIdPublish);
router.delete('/recruitment/posts/:id',deleteRecruitmentPostsId);
router.delete('/tasks/:id',deleteTasksId);
router.post('/tasks/bulk',postTasksBulk);
router.get('/dashboard/tasks',getDashboardTasks);
router.get('/dashboard/candidates',getDashboardCandidates);
router.get('/candidate-periods',getCandidatePeriods);
router.get('/candidates',getCandidates);
router.get('/candidates/:id/cv', getCandidatesIdCv);
router.post('/candidates/acceptance-preview',postCandidatesAcceptancePreview);
router.post('/candidates/accept-bulk',postCandidatesAcceptBulk);
router.post('/candidates/reject-bulk',postCandidatesRejectBulk);
router.patch('/candidates/:id/decision',patchCandidatesIdDecision);
router.get('/internships',getInternships);
router.get('/internships/grading-periods',getGradingPeriods);
router.get('/internships/grading-criteria',getInternshipsGradingCriteria);
router.post('/internships/evaluations/bulk',postInternshipsEvaluationsBulk);
router.put('/internships/:id/evaluation',putInternshipsIdEvaluation);
export default router;
