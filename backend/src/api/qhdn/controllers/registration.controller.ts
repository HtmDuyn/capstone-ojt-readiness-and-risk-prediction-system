
import { studentWindows } from '../../../modules/students/registration-options.service';
import { type RequestHandler } from 'express';

import { positiveId } from '../../../modules/students/student.validation';
import { listWindows, saveWindow } from '../../../modules/ojt-registration/window.service';
import { submit, listRegistrations } from '../../../modules/ojt-registration/registration.service';

const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}};

export const getOjtRegistrationWindows = handle(req=>req.user.roleCode==='STUDENT'?studentWindows('ojt',req.query,req.user):listWindows(req.query));
export const postOjtRegistrationWindows = handle(req=>saveWindow(req.body,req.user.userId),201);
export const patchOjtRegistrationWindowsId = handle(req=>saveWindow(req.body,req.user.userId,positiveId(req.params.id)));
export const postOjtRegistrations = handle(req=>submit(req.body,req.user),201);
export const getOjtRegistrations = handle(req=>listRegistrations(req.query,req.user));
