
import { type RequestHandler } from 'express';

import { positiveId } from '../../../modules/students/student.validation';
import { saveWindow } from '../../../modules/ojt-registration/window.service';

const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}};

export const postOjtRegistrationWindows = handle(req=>saveWindow(req.body,req.user.userId),201);
export const patchOjtRegistrationWindowsId = handle(req=>saveWindow(req.body,req.user.userId,positiveId(req.params.id)));
