import type { Request,RequestHandler } from 'express';
import { readCertificateFile } from '../../../modules/ojt-results/certificates/certificate.service';
import { positiveId } from '../../../shared/validation/primitives';

const actor = (req: Request) => ({ userId: req.user!.userId, roleCode: req.user!.roleCode! });

export const getOjtCertificatesIdFile: RequestHandler = async (req, res, next) => {
  try {
    const file = await readCertificateFile(positiveId(req.params.id), actor(req));
    res.setHeader('Content-Type', file.MimeType);
    res.setHeader('Content-Disposition', `attachment; filename="ojt-certificate"; filename*=UTF-8''${encodeURIComponent(file.FileName).replace(/'/g, '%27')}`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.Content);
  } catch (error) { next(error); }
};
