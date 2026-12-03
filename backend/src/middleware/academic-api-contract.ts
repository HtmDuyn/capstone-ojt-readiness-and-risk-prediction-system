import type { RequestHandler } from 'express';
// Shared by request validation and final OpenAPI contract validation.
import { academicOperations } from '../modules/academic/academic-api-contract';

const matchers=Object.entries(academicOperations).map(([path,methods])=>({
  pattern:new RegExp('^'+path.replace(/\{[^}]+\}/g,'[^/]+')+'/?$'),methods,
}));
export const academicJsonRequests:RequestHandler=(req,res,next)=>{
  const method=req.method.toLowerCase();
  if(!['post','put','patch'].includes(method)||!matchers.some(m=>m.methods.includes(method)&&m.pattern.test(req.path)))return next();
  if(Object.keys(req.query).length){res.status(400).json({success:false,errorCode:'JSON_BODY_REQUIRED',message:'Send input fields in the JSON request body, not query parameters.'});return;}
  const hasBody=Number(req.headers['content-length']??0)>0||req.headers['transfer-encoding']!==undefined;
  if(hasBody&&!req.is('application/json')){res.status(415).json({success:false,errorCode:'JSON_CONTENT_TYPE_REQUIRED',message:'Use Content-Type: application/json.'});return;}
  next();
};
