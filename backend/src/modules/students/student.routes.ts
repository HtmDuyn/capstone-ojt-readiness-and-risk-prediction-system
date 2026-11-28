import { listApplications } from './job-application.service';
import { Router, type RequestHandler } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { authorizeRoles } from '../../middleware/authorize';
import { positiveId } from './student.validation';
import { listStudents, listStudentProgress, patchStudent, patchResult } from './student.service';
import { studentProfile } from './student-profile.service';
import { studentOverview } from './student-overview.service';
import { getAcademicProgressSummaries } from './academic-progress-cache.service';
import { importHistory } from './academic-import.service';
import { listTasks } from '../qhdn/task.service';
import { receiveCV, uploadStudentCV, readCV } from './cv.service';

const router=Router();
router.post('/students/me/cv',authenticate,authorizeRoles('STUDENT'),receiveCV,async(req,res,next)=>{try{
 res.status(201).json({success:true,data:await uploadStudentCV(req.file!,(req as any).user)});
}catch(error){next(error);}});
router.get('/students/:id/cv',authenticate,authorizeRoles('ADMIN','ACADEMIC','OJT_COORD','STUDENT'),async(req,res,next)=>{try{
 const file=await readCV(positiveId(req.params.id),(req as any).user,req.query.cvFileId===undefined?undefined:positiveId(req.query.cvFileId,'cvFileId'));
 res.setHeader('Content-Type',file.MimeType);
 res.setHeader('Content-Disposition',`attachment; filename="cv.pdf"; filename*=UTF-8''${encodeURIComponent(file.FileName).replace(/'/g,'%27')}`);
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.send(file.Content);
}catch(error){next(error);}});
const staff=[authenticate,authorizeRoles('ADMIN','ACADEMIC')];
const read=[authenticate,authorizeRoles('ADMIN','ACADEMIC','STUDENT')];
const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}};
router.get('/job-applications',authenticate,authorizeRoles('ADMIN','OJT_COORD','STUDENT'),handle(req=>listApplications(req.query,req.user)));
router.get('/students/progress',...staff,handle(req=>listStudentProgress(req.query)));
router.get('/students',...staff,handle(req=>listStudents(req.query)));
router.get('/students/overview',...staff,handle(req=>studentOverview(req.query)));
router.get('/students/gpa-summaries', ...staff, async (req, res, next) => {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  res.once('close', cancel);
  try {
    const data = await getAcademicProgressSummaries(req.query.ids, controller.signal);
    if (!controller.signal.aborted) res.json({ success: true, data });
  } catch (error) {
    if (!controller.signal.aborted) next(error);
  } finally {
    res.off('close', cancel);
  }
});
router.get('/students/:id',...read,handle(req=>studentProfile(positiveId(req.params.id),req.query,req.user)));
router.patch('/students/:id',...staff,handle(req=>patchStudent(positiveId(req.params.id),req.body,req.user.userId)));
router.patch('/course-results/:id',...staff,handle(req=>patchResult(positiveId(req.params.id),req.body,req.user.userId)));
router.get('/internship-tasks',authenticate,authorizeRoles('ENTERPRISE','OJT_COORD','ADMIN'),handle(req=>listTasks(req.query,req.user)));
router.get('/academic-imports',...staff,handle(req=>importHistory(req.query)));

export default router;
