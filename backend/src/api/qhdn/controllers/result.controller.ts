import { type RequestHandler } from 'express';
import { publishResults } from '../../../modules/ojt-results/publication/publish.service';
import { extendGradingWindow, gradingAssignments, gradingOverview, gradingTargets, gradingWindow, saveGradingWindow, setOfficialGradingSemester } from '../../../modules/ojt-results/grading/grading-window.service';
import { positiveId } from '../../../shared/validation/primitives';

const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{
  try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}
};

export const postOjtResultsPublish = handle(req => publishResults(req.body, req.user), 202);
export const getGradingWindow = handle(req => gradingWindow(positiveId(req.params.id), req.user));
export const getGradingTargets = handle(req => gradingTargets(req.user));
export const getGradingOverview = handle(req => gradingOverview(positiveId(req.params.id), req.user));
export const putGradingWindow = handle(req => saveGradingWindow(positiveId(req.params.id), req.body, req.user));
export const putGradingExtension = handle(req => extendGradingWindow(positiveId(req.params.id), positiveId(req.params.companyId), req.body, req.user));
export const getGradingAssignments = handle(req => gradingAssignments(positiveId(req.params.id), positiveId(req.params.companyId), req.user));
export const putOfficialGradingSemester = handle(async req => {
  await setOfficialGradingSemester(positiveId(req.params.id), req.body, req.user);
  return { saved: true };
});
