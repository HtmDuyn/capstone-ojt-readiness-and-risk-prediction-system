import type { RequestHandler } from 'express';
import multer from 'multer';
import { validateCertificateFile } from '../../../modules/ojt-results/certificates/certificate.validation';
import { inputError as invalid } from '../../../shared/errors';
import { toUploadedFile } from '../../shared/upload';

const maxSize = 10 * 1024 * 1024;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxSize, files: 1, fields: 0, parts: 1 } }).single('certificate');

export const receiveCertificate: RequestHandler = (req, res, next) => {
  upload(req, res, error => {
    try {
      if (error) throw invalid(error.code === 'LIMIT_FILE_SIZE' ? 'Chứng chỉ tối đa 10 MB.' : 'Dữ liệu tải chứng chỉ không hợp lệ.', error.code === 'LIMIT_FILE_SIZE' ? 413 : 400);
      if (!req.is('multipart/form-data') || !req.file) throw invalid('Chọn file chứng chỉ PDF, JPG hoặc PNG.');
      const file = validateCertificateFile(toUploadedFile(req.file));
      req.file.originalname = file.fileName;
      req.file.mimetype = file.mimeType;
      next();
    } catch (error) { next(error); }
  });
};
