import { createHash } from 'node:crypto';
import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import type { UploadedFile } from '../../../shared/upload.types';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { audit } from '../../system/audit.repository';
import * as cvRepo from './cv.repository';
export { currentCV,currentCVSql,cvMetadataSql } from './cv.repository';

export async function uploadStudentCV(file:UploadedFile,actor:Actor) {
 if(actor.roleCode!=='STUDENT')throw invalid('Chỉ sinh viên được tải CV của mình.',403,'FORBIDDEN');
 return academicTransaction(async c=>{
  const s=await cvRepo.lockActiveStudent(c,actor.userId);
  if(!s)throw invalid('Không tìm thấy hồ sơ sinh viên đang hoạt động.',404,'STUDENT_NOT_FOUND');
  const before=await cvRepo.currentCV(c,s.StudentID),hash=createHash('sha256').update(file.content).digest('hex');
  if(before?.sha256===hash&&before.fileName===file.fileName)return {...before,replayed:true};
  await cvRepo.insertCV(c,s.StudentID,file.fileName,file.content,hash,actor.userId);
  const cv=await cvRepo.currentCV(c,s.StudentID);await audit(c,actor.userId,'StudentCVFiles',cv.id,'UPLOAD_CV',before,cv);return {...cv,replayed:false};
 });
}

export async function readCV(studentId:number,actor:Actor,cvFileId?:number) {
 return readTransaction(async c=>{
  const s=await cvRepo.studentOwner(c,studentId);
  if(!s)throw invalid('Không tìm thấy sinh viên.',404,'STUDENT_NOT_FOUND');
  const own=actor.roleCode==='STUDENT'&&s.UserID===actor.userId;
  const coordinator=actor.roleCode==='OJT_COORD'&&await cvRepo.coordinatorCanReadCV(c,studentId);
  if(!own&&!['ADMIN','ACADEMIC'].includes(actor.roleCode)&&!coordinator)throw invalid('Không có quyền xem CV.',403,'FORBIDDEN');
  const file=await cvRepo.cvFile(c,studentId,cvFileId);
  if(!file)throw invalid('Sinh viên chưa có CV hoặc file không thuộc sinh viên.',404,'CV_NOT_FOUND');return file;
 });
}
