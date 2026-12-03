import { toUploadedFile } from '../../shared/upload';
import type { RequestHandler } from 'express';
import { type Request } from 'express';

import { invalid, positiveId } from '../../../modules/students/student.validation';
import { getAssignmentCertificate, uploadCertificate } from '../../../modules/ojt-results/certificate.service';

const actor = (req: Request) => ({userId:req.user!.userId,roleCode:req.user!.roleCode!});

export const getInternshipsIdCertificate: RequestHandler = async (req,res,next) => {
  try { res.json({success:true,data:await getAssignmentCertificate(positiveId(req.params.id), actor(req))}); } catch(error) { next(error); }
};
export const putInternshipsIdCertificate: RequestHandler = async (req,res,next) => {
  try {
    if(Object.keys(req.query).length) throw invalid('API tải chứng chỉ không nhận query.');
    res.json({success:true,data:await uploadCertificate(positiveId(req.params.id),toUploadedFile(req.file!),actor(req))});
  } catch(error) { next(error); }
};
