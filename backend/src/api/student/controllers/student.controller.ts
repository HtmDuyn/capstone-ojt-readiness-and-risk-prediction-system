import { listApplications } from '../../../modules/students/job-application.service';
import { type RequestHandler } from 'express';

import { positiveId } from '../../../modules/students/student.validation';
import { studentProfile } from '../../../modules/students/student-profile.service';
import { listTasks } from '../../../modules/qhdn/task.service';
import { uploadStudentCV, readCV } from '../../../modules/students/cv.service';

const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}};

export const postStudentsMeCv: RequestHandler = async(req,res,next)=>{try{
 res.status(201).json({success:true,data:await uploadStudentCV(req.file!,(req as any).user)});
}catch(error){next(error);}};
export const getStudentsIdCv: RequestHandler = async(req,res,next)=>{try{
 const file=await readCV(positiveId(req.params.id),(req as any).user,req.query.cvFileId===undefined?undefined:positiveId(req.query.cvFileId,'cvFileId'));
 res.setHeader('Content-Type',file.MimeType);
 res.setHeader('Content-Disposition',`attachment; filename="cv.pdf"; filename*=UTF-8''${encodeURIComponent(file.FileName).replace(/'/g,'%27')}`);
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.send(file.Content);
}catch(error){next(error);}};
export const getJobApplications = handle(req=>listApplications(req.query,req.user));
export const getStudentsId = handle(req=>studentProfile(positiveId(req.params.id),req.query,req.user));
export const getInternshipTasks = handle(req=>listTasks(req.query,req.user));
