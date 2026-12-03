import { type RequestHandler } from 'express';
import { deleteDraftWindow,editWindowSchedule } from '../../../modules/recruitment/schedules/schedule.service';
import { finalizeWindow,listWindows,saveWindow } from '../../../modules/recruitment/windows/window.service';
import { positiveId } from '../../../shared/validation/primitives';

const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}};

export const patchWindowsIdSchedule = handle(r=>editWindowSchedule(positiveId(r.params.id),r.body,r.user.userId));

export const deleteWindowsId = handle(r=>deleteDraftWindow(positiveId(r.params.id),r.user.userId));

export const postWindows = handle(r=>saveWindow(r.body,r.user.userId),201);

export const getWindows = handle(r=>listWindows(r.query));

export const postWindowsIdFinalize = handle(r=>finalizeWindow(positiveId(r.params.id),r.body,r.user.userId));

export const patchWindowsId = handle(r=>saveWindow(r.body,r.user.userId,positiveId(r.params.id)));
