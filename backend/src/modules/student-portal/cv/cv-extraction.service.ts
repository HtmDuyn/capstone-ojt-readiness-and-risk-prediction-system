import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import { type Actor } from '../../../shared/actor.types';
import { AI_MAINTENANCE_MESSAGE,isAiMaintenance } from '../../../shared/ai-maintenance';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { currentCV } from '../../students/cv/cv.service';
import { academicProgressWithClient } from '../../students/progress/academic-progress';
import { audit } from '../../system/audit.repository';
import { ownStudent,type Row } from '../student-context.service';
import { cvProviderConfig,CvProviderError,extractCvWithGemini } from './gemini-cv.provider';
import * as cvRepo from './cv-extraction.repository';
import { CV_SCHEMA_VERSION,validateCvProfile } from './cv-profile.schema';

async function migrationGuard<T>(work:()=>Promise<T>) {
 try{return await work();}catch(e:any){if(e.code==='42P01')throw invalid('Cần chạy migration CV extraction trước khi dùng tính năng này.',503,'CV_MIGRATION_REQUIRED');throw e;}
}

function analysisApi(r:Row|null) {
 if(!r)return null;
 return {id:r.AnalysisID,cvFileId:r.CVFileID,status:r.Status,revision:r.Revision,schemaVersion:r.SchemaVersion,
  modelVersion:r.Model,profile:r.Profile,extractedProfile:r.ExtractedProfile,confirmedAt:r.ConfirmedAt,
  updatedAt:r.UpdatedAt,error:r.Failure ? {...r.Failure,message:isAiMaintenance(r.Failure.code)?AI_MAINTENANCE_MESSAGE:r.Failure.message} : null,evidenceVerified:false,
  reviewMessage:'Hãy đối chiếu kết quả với CV gốc trước khi xác nhận. Thông tin trống có thể chưa được cung cấp hoặc chưa đọc rõ; bạn có thể bổ sung, chỉnh sửa.',
  confirmationRequired:r.Status!=='CONFIRMED',canRetry:r.Status==='FAILED'||(r.Status==='PROCESSING'&&Date.now()-new Date(r.StartedAt).getTime()>120000)};
}

async function lockStudent(c:PoolClient,actor:Actor) {
 const student=await ownStudent(c,actor);
 await cvRepo.lockStudent(c,student.StudentID);
 return student;
}

export async function matchingProfile(actor:Actor) {
 return migrationGuard(()=>readTransaction(async c=>{
  const student=await ownStudent(c,actor),cv=await currentCV(c,student.StudentID);
  const r=cv?await cvRepo.latestAnalysis(c,student.StudentID,cv.id,CV_SCHEMA_VERSION,process.env.GEMINI_MODEL?.trim()||null):null;
  const academic=await academicProgressWithClient(c,student.StudentID);
  const program=await cvRepo.programIdentity(c,student.ProgramID);
  const officialAcademic={programCode:program?.ProgramCode??null,major:program?.SpecializationName??null,gpa:academic.gpa,gpaScale:academic.gpaScale};
  const discrepancies:string[]=[];
  for(const e of r?.Profile?.education??[]){
   if(e.gpa!==null&&e.gpaScale===academic.gpaScale&&academic.gpa!==null&&Math.abs(e.gpa-academic.gpa)>0.01)discrepancies.push('CV_GPA_DIFFERS_FROM_ACADEMIC_RECORD');
   if(e.gpa!==null&&academic.gpaScale!==null&&e.gpaScale!==academic.gpaScale)discrepancies.push('CV_GPA_SCALE_REQUIRES_REVIEW');
   if(e.major&&officialAcademic.major&&e.major.trim().toLowerCase()!==officialAcademic.major.trim().toLowerCase())discrepancies.push('CV_MAJOR_REQUIRES_REVIEW');
  }
  return {cv,status:!cv?'NO_CV':r?.Status??'NOT_ANALYZED',analysis:analysisApi(r),officialAcademic,
   discrepancies:[...new Set(discrepancies)],usableForMatching:r?.Status==='CONFIRMED',
   message:'Thông tin trích xuất cần sinh viên kiểm tra. Đoạn trích/số trang là căn cứ do model cung cấp, chưa được đối chiếu tự động. Ngành và GPA chính thức luôn lấy từ dữ liệu nhà trường.'};
 }));
}

export async function analyzeCurrentCv(body:unknown,actor:Actor) {
 const b=inputObject(body,['cvFileId','consent']);const cvFileId=positiveId(b.cvFileId,'cvFileId');
 if(b.consent!==true)throw invalid('Cần đồng ý gửi nội dung file CV đến Gemini để trích xuất.',400,'CV_CONSENT_REQUIRED');
 let config;try{config=cvProviderConfig();}catch(e){if(e instanceof CvProviderError)throw invalid(e.message,503,e.code);throw e;}
 const prepared=await migrationGuard(()=>academicTransaction(async c=>{
  const student=await lockStudent(c,actor),cv=await currentCV(c,student.StudentID);
  if(!cv||cv.id!==cvFileId)throw invalid('Hãy phân tích phiên bản CV hiện tại của chính bạn.',409,'CV_VERSION_CHANGED');
  const old=await cvRepo.lockedAnalysisForFile(c,cvFileId,CV_SCHEMA_VERSION,config.model);
  if(old&&(['NEEDS_REVIEW','CONFIRMED'].includes(old.Status)||(old.Status==='PROCESSING'&&Date.now()-new Date(old.StartedAt).getTime()<120000)))return {cached:old,file:null,token:null,studentId:student.StudentID};
  const token=randomUUID();
  const record=await cvRepo.claimAnalysis(c,student.StudentID,cvFileId,cv.sha256,CV_SCHEMA_VERSION,config.model,token);
  const file=await cvRepo.cvContent(c,cvFileId,student.StudentID);
  return {cached:null,record,file,token,studentId:student.StudentID};
 }));
 if(prepared.cached)return {analysis:analysisApi(prepared.cached),replayed:true};
 let profile:ReturnType<typeof validateCvProfile>|null=null,failure:{code:string;message:string;httpStatus?:number;requestId?:string}|null=null;
 try{profile=await extractCvWithGemini(prepared.file!,config);}catch(e){failure=e instanceof CvProviderError?{code:e.code,message:e.message,httpStatus:e.httpStatus,requestId:e.requestId}:{code:'CV_PROVIDER_FAILED',message:'Không đọc được CV; có thể thử lại sau.'};}
 const reviewMessage=profile?'Mình đã đọc xong CV. Bạn hãy kiểm tra từng nhóm thông tin, chỉnh lại những mục chưa đúng rồi xác nhận hồ sơ nhé.':null;
 // The provider requests run outside the database transaction.
 return migrationGuard(()=>academicTransaction(async c=>{
  await lockStudent(c,actor);const cv=await currentCV(c,prepared.studentId);
  if(cv?.id!==cvFileId){profile=null;failure={code:'CV_VERSION_CHANGED',message:'CV đã thay đổi trong lúc phân tích; hãy phân tích file mới.'};}
  const r=await cvRepo.finishAnalysis(c,cvFileId,prepared.token!,failure?'FAILED':'NEEDS_REVIEW',profile,failure);
  if(!r)throw invalid('Tác vụ CV đã được thay thế; tải lại trạng thái.',409,'CV_ANALYSIS_SUPERSEDED');
  await audit(c,actor.userId,'StudentCVExtractions',r.AnalysisID,'ANALYZE_CV',null,{cvFileId,status:r.Status,model:r.Model});
  return {analysis:analysisApi(r),replayed:false,reviewMessage};
 }));
}

export async function updateMatchingProfile(body:unknown,actor:Actor) {
 const b=inputObject(body,['analysisId','revision','profile','confirm']);
 const id=positiveId(b.analysisId,'analysisId'),revision=positiveId(b.revision,'revision');
 if(typeof b.confirm!=='boolean')throw invalid('confirm must be boolean.');
 const profile=validateCvProfile(b.profile);
 return migrationGuard(()=>academicTransaction(async c=>{
  const student=await lockStudent(c,actor),cv=await currentCV(c,student.StudentID);
  const r=await cvRepo.lockedAnalysis(c,id,student.StudentID);
  if(!r)throw invalid('Không tìm thấy kết quả đọc CV của bạn.',404,'CV_ANALYSIS_NOT_FOUND');
  const latest=cv?await cvRepo.latestAnalysisId(c,cv.id,student.StudentID,CV_SCHEMA_VERSION,process.env.GEMINI_MODEL?.trim()||null):null;
  if(!cv||r.CVFileID!==cv.id||r.AnalysisID!==latest)throw invalid('Phiên bản CV/kết quả đã thay đổi; hãy tải lại.',409,'CV_VERSION_CHANGED');
  if(r.Revision!==revision)throw invalid('Hồ sơ đã được chỉnh sửa; hãy tải lại phiên bản mới.',409,'CV_PROFILE_CONFLICT');
  if(!['NEEDS_REVIEW','CONFIRMED'].includes(r.Status))throw invalid('Chưa có kết quả hợp lệ để xác nhận.',409,'CV_PROFILE_NOT_READY');
  const saved=await cvRepo.saveProfile(c,id,profile,b.confirm as boolean);
  await audit(c,actor.userId,'StudentCVExtractions',id,b.confirm?'CONFIRM_CV_PROFILE':'EDIT_CV_PROFILE',
   {revision:r.Revision,status:r.Status},{revision:saved.Revision,status:saved.Status});
  return {analysis:analysisApi(saved)};
 }));
}
