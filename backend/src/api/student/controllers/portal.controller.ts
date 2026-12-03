import { type RequestHandler } from 'express';
import { notifications,readNotification } from '../../../modules/student-portal/academic/academic.service';
import { studyOverview,studyPeriods } from '../../../modules/student-portal/academic/study-period.service';
import { analyzeCurrentCv,matchingProfile,updateMatchingProfile } from '../../../modules/student-portal/cv/cv-extraction.service';
import { dashboard,internships } from '../../../modules/student-portal/internships/overview.service';
import { ownRecruitmentAssignment } from '../../../modules/student-portal/internships/recruitment-assignment.service';
import { matchStudentJobs } from '../../../modules/student-portal/job-matching/job-matching.service';
import { submitTask,taskSubmissions } from '../../../modules/student-portal/tasks/task.service';
import { applyToPosition,studentOpportunities } from '../../../modules/students/applications/job-application.service';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId } from '../../../shared/validation/primitives';
import { toUploadedFile } from '../../shared/upload';

const handle = (work: (req: any) => Promise<unknown>, status = 200): RequestHandler => async (req, res, next) => {
  try { res.status(status).json({success: true, data: await work(req)}); } catch (error) { next(error); }
};

export const getStudentsMeRecruitmentAssignment = handle(r => {
  if(Object.keys(r.query).length)throw invalid('This endpoint does not accept query parameters.');
  return ownRecruitmentAssignment(r.user);
});

export const getStudentsMeStudyPeriods = handle(r => studyPeriods(r.query, r.user));

export const getStudentsMeStudyOverview = handle(r => studyOverview(r.query, r.user));

export const postStudentsMeCvAnalyses = handle(r => analyzeCurrentCv(r.body, r.user));

export const getStudentsMeMatchingProfile = handle(r => {
  if (Object.keys(r.query).length) {
    throw invalid('This endpoint does not accept query parameters.');
  }
  return matchingProfile(r.user);
});

export const patchStudentsMeMatchingProfile = handle(r => updateMatchingProfile(r.body, r.user));

export const postStudentsMeJobMatches = handle(r => {
  if(Object.keys(r.query).length)throw invalid('Gửi windowId và consent trong JSON body.');
  return matchStudentJobs(r.body,r.user);
});

export const getStudentsMeOjtRiskAssessment = handle(r => {
  if(Object.keys(r.query).length)throw invalid('This endpoint does not accept query parameters.');
  if(Number(r.headers['content-length']??0)>0||r.headers['transfer-encoding'])throw invalid('This endpoint does not accept a request body.');
  return studyOverview({view:'current'},r.user).then(result=>result.assessment);
});

export const getStudentsMeNotifications = handle(r => notifications(r.query, r.user));

export const patchStudentsMeNotificationsId = handle(r => {
  const body = inputObject(r.body, ['isRead']);
  if (typeof body.isRead !== 'boolean') throw invalid('isRead must be boolean.');
  return readNotification(positiveId(r.params.id), r.user, body.isRead);
});

export const getStudentsMeInternships = handle(r => internships(r.query,r.user));

export const getStudentsMeTasks = handle(async r => {
  const query = r.query;
  for (const key of Object.keys(query)) if (!['ojtSemesterId','page','limit'].includes(key)) throw invalid('Unknown task parameter: ' + key);
  return (await internships({ ojtSemesterId: query.ojtSemesterId,
    tasksPage: query.page, tasksLimit: query.limit, include: 'tasks' }, r.user)).tasks;
});

export const getStudentsMeTasksIdSubmissions = handle(r => taskSubmissions(positiveId(r.params.id, 'taskId'), r.query, r.user));

export const postStudentsMeTasksIdSubmissions = handle(r => {
  if (Object.keys(r.query).length) throw invalid('Send submission fields in the JSON body.');
  return submitTask(positiveId(r.params.id, 'taskId'), r.body, r.user, r.file ? toUploadedFile(r.file) : undefined);
}, 201);

export const getStudentsMeOpportunities = handle(r => studentOpportunities(r.query, r.user));

export const getStudentsMeDashboard = handle(r => dashboard(r.query,r.user));

export const postJobApplications = handle(r => applyToPosition(r.body, r.user), 201);
