import type { Request, RequestHandler } from 'express';
import { invalid, positiveId } from '../../../modules/students/student.validation';
import { studentCertificates } from '../../../modules/ojt-results/certificate.service';

const actor = (req: Request) => ({ userId: req.user!.userId, roleCode: req.user!.roleCode! });

export const getStudentsMeOjtCertificates: RequestHandler = async (req, res, next) => {
  try {
    if (Object.keys(req.query).some(key => key !== 'ojtSemesterId')) throw invalid('Tham số chứng chỉ không hợp lệ.');
    res.json({ success: true, data: await studentCertificates(positiveId(req.query.ojtSemesterId, 'ojtSemesterId'), actor(req)) });
  } catch (error) { next(error); }
};
