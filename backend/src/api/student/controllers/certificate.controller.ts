import type { Request,RequestHandler } from 'express';
import { studentCertificates } from '../../../modules/ojt-results/certificates/certificate.service';
import { inputError as invalid } from '../../../shared/errors';
import { positiveId } from '../../../shared/validation/primitives';

const actor = (req: Request) => ({ userId: req.user!.userId, roleCode: req.user!.roleCode! });

export const getStudentsMeOjtCertificates: RequestHandler = async (req, res, next) => {
  try {
    if (Object.keys(req.query).some(key => key !== 'ojtSemesterId')) throw invalid('Tham số chứng chỉ không hợp lệ.');
    res.json({ success: true, data: await studentCertificates(positiveId(req.query.ojtSemesterId, 'ojtSemesterId'), actor(req)) });
  } catch (error) { next(error); }
};
