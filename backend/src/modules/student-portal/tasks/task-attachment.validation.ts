import { inputError as invalid } from '../../../shared/errors';
import type { UploadedFile } from '../../../shared/upload.types';

export const maxTaskAttachmentSize = 10 * 1024 * 1024;

export function validateTaskAttachment(file: UploadedFile) {
  if (!file.content.length || file.content.length > maxTaskAttachmentSize) {
    throw invalid('File bài làm phải có dung lượng từ 1 byte đến 10 MB.', 413);
  }
  const decoded = Buffer.from(file.fileName, 'latin1').toString('utf8');
  const name = /^[\x00-\xff]*$/.test(file.fileName) && !decoded.includes('\ufffd') ? decoded : file.fileName;
  file.fileName = name.split(/[\\/]/).pop()!.replace(/[\x00-\x1f\x7f]/g, '').slice(-255);
  const ext = file.fileName.split('.').pop()?.toLowerCase();
  const bytes = file.content;
  const zip = bytes.subarray(0, 4).equals(Buffer.from([80,75,3,4])) || bytes.subarray(0, 4).equals(Buffer.from([80,75,5,6]));
  const ole = bytes.subarray(0, 8).equals(Buffer.from([208,207,17,224,161,177,26,225]));
  const types: Record<string, string> = {
    pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain',
  };
  let valid = false;
  if (ext === 'pdf') valid = bytes.subarray(0, 5).toString() === '%PDF-' && bytes.subarray(-2048).includes(Buffer.from('%%EOF'));
  if (ext === 'png') valid = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (ext === 'jpg' || ext === 'jpeg') valid = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (ext === 'zip') valid = zip;
  if (ext && ['doc','xls','ppt'].includes(ext)) valid = ole;
  if (ext && ['docx','xlsx','pptx'].includes(ext)) {
    valid = zip && bytes.includes(Buffer.from('[Content_Types].xml'))
      && bytes.includes(Buffer.from(ext === 'docx' ? 'word/' : ext === 'xlsx' ? 'xl/' : 'ppt/'));
  }
  if (ext === 'txt') {
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); valid = !bytes.includes(0); } catch { valid = false; }
  }
  if (!ext || !types[ext] || !valid) {
    throw invalid('Chọn file PDF, Word, Excel, PowerPoint, ZIP, PNG, JPG hoặc TXT đúng định dạng.', 400, 'INVALID_TASK_ATTACHMENT');
  }
  file.mimeType = types[ext];
  return file;
}
