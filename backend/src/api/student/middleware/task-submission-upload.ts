import multer from 'multer';
import type { RequestHandler } from 'express';
import { invalid } from '../../../modules/students/student.validation';
import { maxTaskAttachmentSize } from '../../../modules/student-portal/task-attachment.validation';

const upload = multer({ storage: multer.memoryStorage(), limits: {
  fileSize: maxTaskAttachmentSize, files: 1, fields: 1, fieldSize: 40000, parts: 2,
} }).single('attachment');
export const receiveTaskSubmission: RequestHandler = (req, res, next) => {
  if (req.is('application/json')) return next();
  if (!req.is('multipart/form-data')) return next(invalid('Dùng JSON hoặc multipart/form-data để nộp bài.', 415));
  upload(req, res, error => {
    if (error) return next(invalid(error.code === 'LIMIT_FILE_SIZE' ? 'File bài làm tối đa 10 MB.' : 'Dữ liệu đính kèm không hợp lệ.', error.code === 'LIMIT_FILE_SIZE' ? 413 : 400));
    // Validate once in submitTask, before opening the database transaction.
    next();
  });
};

