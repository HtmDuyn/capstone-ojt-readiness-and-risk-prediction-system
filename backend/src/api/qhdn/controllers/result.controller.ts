import { type RequestHandler } from 'express';
import { publishResults } from '../../../modules/ojt-results/publication/publish.service';

const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{
  try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}
};

export const postOjtResultsPublish = handle(req => publishResults(req.body, req.user), 202);
