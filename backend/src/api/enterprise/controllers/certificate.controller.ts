import type { RequestHandler } from 'express';
import { type Request } from 'express';

import { invalid, positiveId } from '../../../modules/students/student.validation';
import { getAssignmentCertificate, readCertificateFile, studentCertificates, uploadCertificate } from '../../../modules/ojt-results/certificate.service';

const actor = (req: Request) => ({userId:req.user!.userId,roleCode:req.user!.roleCode!});

export const getInternshipsIdCertificate: RequestHandler = async (req,res,next) => {
  try { res.json({success:true,data:await getAssignmentCertificate(positiveId(req.params.id), actor(req))}); } catch(error) { next(error); }
};
export const putInternshipsIdCertificate: RequestHandler = async (req,res,next) => {
  try {
    if(Object.keys(req.query).length) throw invalid('API tải chứng chỉ không nhận query.');
    res.json({success:true,data:await uploadCertificate(positiveId(req.params.id),req.file!,actor(req))});
  } catch(error) { next(error); }
};
export const getStudentsMeOjtCertificates: RequestHandler = async (req,res,next) => {
  try {
    if(Object.keys(req.query).some(key=>key!=='ojtSemesterId')) throw invalid('Tham số chứng chỉ không hợp lệ.');
    res.json({success:true,data:await studentCertificates(positiveId(req.query.ojtSemesterId,'ojtSemesterId'),actor(req))});
  } catch(error) { next(error); }
};
export const getOjtCertificatesIdFile: RequestHandler = async (req,res,next) => {
  try {
    const file = await readCertificateFile(positiveId(req.params.id),actor(req));
    res.setHeader('Content-Type',file.MimeType);
    res.setHeader('Content-Disposition',`attachment; filename="ojt-certificate"; filename*=UTF-8''${encodeURIComponent(file.FileName).replace(/'/g,'%27')}`);
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.send(file.Content);
  } catch(error) { next(error); }
};
