import type { UploadedFile } from '../../shared/upload.types';

export function toUploadedFile(file: Express.Multer.File): UploadedFile {
  return { fileName: file.originalname, mimeType: file.mimetype, size: file.size, content: file.buffer };
}
