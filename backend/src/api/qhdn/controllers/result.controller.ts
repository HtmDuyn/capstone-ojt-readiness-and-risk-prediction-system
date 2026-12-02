import { type RequestHandler } from 'express';

import { positiveId, enumValue } from '../../../modules/students/student.validation';
import { list, resultCsv } from '../../../modules/ojt-results/result.service';
import { publishResults } from '../../../modules/ojt-results/publish.service';
import { scheduleAccountEmailDelivery } from '../../../jobs/provisioning';

const handle=(work:(req:any)=>Promise<unknown>,status=200):RequestHandler=>async(req,res,next)=>{
  try{res.status(status).json({success:true,data:await work(req)});}catch(error){next(error);}
};

export const postOjtResultsPublish = handle(async req=>{
  const result=await publishResults(req.body,req.user);
  if(result.queuedEmails)scheduleAccountEmailDelivery();
  return result;
},202);
export const getOjtResults = handle(req=>list(req.query,undefined,false,undefined,undefined,req.user.roleCode==='ACADEMIC'));
export const getOjtSemestersIdResultsExport: RequestHandler = async(req,res,next)=>{
  try{
    const format=enumValue(req.query.format??'csv',['csv','json','pdf'],'format');
    const data=await list(req.query,positiveId(req.params.id),true,undefined,undefined,req.user!.roleCode==='ACADEMIC');
    if(format==='json'){res.json({success:true,data});return;}
    if (format === 'pdf') {
      const { resultPdf } = await import('../../../modules/ojt-results/result.pdf.js');
      const semesterId = positiveId(req.params.id);
      const pdf = await resultPdf(data.items, semesterId);
      res.setHeader('Content-Disposition', `attachment; filename="ojt-results-${semesterId}.pdf"`);
      res.type('application/pdf').send(pdf);
      return;
    }
    res.setHeader('Content-Disposition',`attachment; filename="ojt-results-${positiveId(req.params.id)}.csv"`);
    res.type('text/csv; charset=utf-8').send(resultCsv(data.items));
  }catch(error){next(error);}
};
