import multer from 'multer';
import type { RequestHandler } from 'express';
import { invalid } from '../../../modules/students/student.validation';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 3, fieldSize: 16384, parts: 4 },
}).single('cv');

export const receiveCV: RequestHandler = (req, res, next) => {
  upload(req, res, error => {
    try {
      if (error) throw invalid(error.code === 'LIMIT_FILE_SIZE' ? 'CV tối đa 10 MB.' : 'Dữ liệu upload CV không hợp lệ.', error.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'INVALID_CV_UPLOAD');
      if (!req.is('multipart/form-data') || !req.file) throw invalid('Gửi file PDF trong trường cv bằng multipart/form-data.');
      if (Object.keys(req.body??{}).length) throw invalid('API upload CV chỉ nhận trường file cv.');
      if (req.file) {
        const file = req.file;
        if (!/\.pdf$/i.test(file.originalname))
          throw invalid('Tên file CV phải có phần mở rộng .pdf. Hãy xuất CV thành PDF, không chỉ đổi tên đuôi file.',400,'INVALID_CV_FILE');
        // Some PDF exporters prepend whitespace or a UTF-8 BOM. Accept only
        // this bounded preamble, never arbitrary content before the signature.
        // Preserve original bytes: trimming could invalidate PDF xref offsets.
        const headerOffset=file.buffer.subarray(0,1029).indexOf(Buffer.from('%PDF-'));
        const preamble=file.buffer.subarray(0,Math.max(0,headerOffset)).toString('latin1');
        if (headerOffset<0||headerOffset>1024||!/^(?:\xEF\xBB\xBF)?[\x09\x0A\x0C\x0D\x20]*$/.test(preamble))
          throw invalid('Nội dung file không có phần đầu định dạng PDF (%PDF-). Hãy mở file và xuất lại thành PDF rồi tải lên.',400,'INVALID_CV_FILE');
        if (!file.buffer.subarray(-2048).includes(Buffer.from('%%EOF')))
          throw invalid('File thiếu dấu kết thúc PDF (%%EOF) trong phần cuối. File có thể chưa tải đủ hoặc bị lỗi; hãy lưu/xuất lại thành PDF.',400,'INVALID_CV_FILE');
        if (file.mimetype !== 'application/pdf')
          throw invalid(`Nội dung có dấu hiệu PDF nhưng kiểu file gửi lên là ${file.mimetype || 'không xác định'}. Chọn trường cv dạng File và Content-Type application/pdf trong multipart/form-data.`,400,'INVALID_CV_FILE');
        file.originalname = file.originalname.split(/[\\/]/).pop()!.replace(/[\x00-\x1f\x7f]/g, '').slice(0,255);
      }
      next();
    } catch (error) { next(error); }
  });
};

