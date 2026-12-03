import { updateEnterpriseProfile } from '../../../modules/enterprise/enterprise-profile.service';
import { type RequestHandler } from 'express';

import { positiveId } from '../../../modules/students/student.validation';
import { dashboardCandidates, enterpriseProfile, enterpriseCandidates, enterpriseCandidatePeriods, enterpriseInternships, enterpriseCandidateCV } from '../../../modules/enterprise/enterprise.service';
import { decision } from '../../../modules/ojt-coordination/workflow.service';
import { submitEvaluation } from '../../../modules/enterprise/bulk-evaluation.service';
import { bulkAcceptance } from '../../../modules/enterprise/bulk-acceptance.service';
import { bulkRejection } from '../../../modules/enterprise/bulk-rejection.service';
import { bulkEvaluate } from '../../../modules/enterprise/bulk-evaluation.service';
import { enterpriseWindows, enterprisePosts, saveEnterprisePost, deleteEnterprisePost } from '../../../modules/enterprise/enterprise-recruitment.service';

import { dashboardTasks, assignTasks, deleteUnusedTask } from '../../../modules/internship-tasks/task.service';
import { getEnterpriseGradingCriteria } from '../../../modules/academic/grading-criteria.service';

const handle = (work: (req: any) => Promise<unknown>, status = 200): RequestHandler => async (req,res,next) => {
  try { res.status(status).json({success:true,data:await work(req)}); } catch(error) { next(error); }
};

export const getProfile = handle(req=>enterpriseProfile(req.user));
export const patchProfile = handle(req=>updateEnterpriseProfile(req.body,req.user));
export const getRecruitmentWindows = handle(req=>enterpriseWindows(req.query,req.user));
export const getRecruitmentPosts = handle(req=>enterprisePosts(req.query,req.user));
export const postRecruitmentPosts = handle(req=>saveEnterprisePost(req.body,req.user),201);
export const patchRecruitmentPostsId = handle(req=>saveEnterprisePost(req.body,req.user,positiveId(req.params.id)));
export const postRecruitmentPostsIdPublish = handle(req=>saveEnterprisePost({status:'PUBLISHED'},req.user,positiveId(req.params.id)));
export const deleteRecruitmentPostsId = handle(req=>deleteEnterprisePost(positiveId(req.params.id),req.user));
export const deleteTasksId = handle(req=>deleteUnusedTask(positiveId(req.params.id),req.user));
export const postTasksBulk = handle(req=>assignTasks(req.body,req.user));
export const getDashboardTasks = handle(req=>dashboardTasks(req.user));
export const getDashboardCandidates = handle(req=>dashboardCandidates(req.user));
export const getCandidatePeriods = handle(req=>enterpriseCandidatePeriods(req.user));
export const getCandidates = handle(req=>enterpriseCandidates(req.query,req.user));
export const getCandidatesIdCv: RequestHandler = async (req,res,next) => {
  try {
    const file = await enterpriseCandidateCV(positiveId(req.params.id), { userId: req.user!.userId, roleCode: 'ENTERPRISE' });
    res.setHeader('Content-Type','application/pdf');
    res.setHeader('Content-Disposition',`inline; filename="cv.pdf"; filename*=UTF-8''${encodeURIComponent(file.FileName).replace(/'/g,'%27')}`);
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.send(file.Content);
  } catch (error) { next(error); }
};
export const postCandidatesAcceptancePreview = handle(req=>bulkAcceptance(req.body,req.user));
export const postCandidatesAcceptBulk = handle(req=>bulkAcceptance(req.body,req.user,true));
export const postCandidatesRejectBulk = handle(req=>bulkRejection(req.body,req.user));
export const patchCandidatesIdDecision = handle(req=>decision(positiveId(req.params.id),req.body,req.user));
export const getInternships = handle(req=>enterpriseInternships(req.query,req.user));
export const getInternshipsGradingCriteria = handle(req=>getEnterpriseGradingCriteria(req.query,req.user));
export const postInternshipsEvaluationsBulk = handle(req=>bulkEvaluate(req.body,req.user));
export const putInternshipsIdEvaluation = handle(req=>submitEvaluation(positiveId(req.params.id),req.body,req.user));
