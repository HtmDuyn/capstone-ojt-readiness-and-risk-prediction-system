import { inputError as invalid } from '../../../shared/errors';
import type { UploadedFile } from '../../../shared/upload.types';

const maxSize = 10 * 1024 * 1024;

export function validateCertificateFile(file: UploadedFile) {
  if (!file.content.length || file.content.length > maxSize) throw invalid('Chứng chỉ tối đa 10 MB.', 413);
  const bytes = file.content;
  const pdf = /\.pdf$/i.test(file.fileName) && bytes.subarray(0, 5).toString() === '%PDF-'
    && bytes.subarray(-2048).includes(Buffer.from('%%EOF'));
  const png = /\.png$/i.test(file.fileName) && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg = /\.jpe?g$/i.test(file.fileName) && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const mime = pdf ? 'application/pdf' : png ? 'image/png' : jpeg ? 'image/jpeg' : null;
  if (!mime || file.mimeType !== mime) throw invalid('Chỉ nhận chứng chỉ PDF, JPG hoặc PNG đúng định dạng.', 400, 'INVALID_CERTIFICATE_FILE');
  // Multipart filename headers are decoded as Latin-1 by multer. Recover UTF-8
  // names when possible, while preserving filenames already supplied as Unicode.
  const decoded = Buffer.from(file.fileName, 'latin1').toString('utf8');
  const name = /^[\x00-\xff]*$/.test(file.fileName) && !decoded.includes('\ufffd') ? decoded : file.fileName;
  file.fileName = name.split(/[\\/]/).pop()!.replace(/[\x00-\x1f\x7f]/g, '').slice(-255);
  return file;
}
