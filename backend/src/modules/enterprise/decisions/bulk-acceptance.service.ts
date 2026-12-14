import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { writeTransaction } from '../../../database/write-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,requiredText } from '../../../shared/validation/primitives';
import { ids } from '../../combo-registration/combo.validation';
import { enterpriseScope } from '../../enterprise-access/enterprise-access.service';
import { decision } from '../../ojt-coordination/workflow.service';
import { notifyCoordination } from '../../ojt-coordination/coordination-notification.repository';
import { assertPostPhase } from '../../recruitment/windows/round-policy';
import { audit } from '../../system/audit.repository';
import { bulkAcceptanceSchemaReady,findBulkAcceptanceReplay,findBulkCandidates,findBulkSemester,setBulkCompanyContext } from './bulk-acceptance.repository';

async function preview(c:PoolClient,candidateIds:number[],companyId:number,actor:Actor){
 const candidates=(await findBulkCandidates(c, [candidateIds,companyId])).rows;
 if(candidates.length!==candidateIds.length)throw invalid('Hồ sơ không tồn tại hoặc không thuộc doanh nghiệp.',404,'CANDIDATE_NOT_FOUND');
 const seen=new Set<string>(),checkedPosts=new Set<number>();
 for(const candidate of candidates){
  if(candidate.Decision!=='PENDING'||candidate.IsSuperseded)
   throw invalid('Chỉ nhận hồ sơ mới nhất đang chờ duyệt. Vui lòng tải lại danh sách.',409,'CANDIDATE_NOT_PENDING');
  if (!candidate.OfficialAcademicPeriodID) throw invalid('Có sinh viên chưa xác định được kỳ OJT chính thức.',409,'OJT_OFFICIAL_SEMESTER_REQUIRED');
  const key=candidate.OfficialAcademicPeriodID+':'+candidate.StudentID;
  if(seen.has(key))throw invalid('Một sinh viên chỉ được nhận một lần trong cùng kỳ.',409);
  seen.add(key);
  if(candidate.ApplicationPostID&&!checkedPosts.has(candidate.ApplicationPostID)){
   await assertPostPhase(c,candidate.ApplicationPostID,'RESULTS');
   checkedPosts.add(candidate.ApplicationPostID);
  }
 }
 const semesterIds=[...new Set(candidates.map(candidate=>candidate.OJTSemesterID))].sort((a,b)=>a-b);
 const capacityRows=semesterIds.length?(await findBulkSemester(c, [companyId,semesterIds])).rows:[];
 const semesters=capacityRows.map(row=>{
  const semesterId=row.semesterId;
  const selectedCount=candidates.filter(candidate=>candidate.OJTSemesterID===semesterId).length;
  const afterCount=row.currentCount+selectedCount;
  return {ojtSemesterId:semesterId,name:row.name,capacity:row.capacity,currentCount:row.currentCount,selectedCount,afterCount,excessCount:Math.max(0,afterCount-row.capacity)};
 });
 const officialPeriods=candidates.map(candidate=>candidate.OfficialAcademicPeriodID);
 const confirmationToken=createHash('sha256').update(JSON.stringify({actor:actor.userId,companyId,candidateIds,officialPeriods,semesters})).digest('hex');
 return {candidateIds,semesters,totalSelected:candidateIds.length,overCapacity:semesters.some(item=>item.excessCount>0),confirmationToken};
}

export async function bulkAcceptance(body:unknown,actor:Actor,commit=false){
 if(actor.roleCode!=='ENTERPRISE')throw invalid('Chức năng dành cho doanh nghiệp.',403,'FORBIDDEN');
 const b=inputObject(body,commit?['candidateIds','confirmationToken','allowOverCapacity','reason']:['candidateIds']);
 const candidateIds=ids(b.candidateIds,'candidateIds',200);
 if(!candidateIds.length)throw invalid('Chọn ít nhất một sinh viên.');
 const token=commit?requiredText(b.confirmationToken,'confirmationToken',64):null;
 const reason=commit?requiredText(b.reason,'reason',2000):null;
 if(commit&&typeof b.allowOverCapacity!=='boolean')throw invalid('allowOverCapacity phải là boolean.');
 return writeTransaction(async c=>{
  const companyId=(await enterpriseScope(c,actor))!;
  if(commit){
   const prior=(await findBulkAcceptanceReplay(c, [actor.userId,companyId,token])).rows[0];
   if(prior){if(JSON.stringify(prior.result.candidateIds)!==JSON.stringify(candidateIds))throw invalid('Danh sách không khớp lần xác nhận.',409);return {...prior.result,replayed:true};}
  }
  const result=await preview(c,candidateIds,companyId,actor);
  if(!commit)return result;
  if(token!==result.confirmationToken)throw invalid('Chỉ tiêu hoặc số sinh viên đã nhận đã thay đổi. Hãy kiểm tra và xác nhận lại.',409,'BULK_ACCEPTANCE_CHANGED');
  if(result.overCapacity&&!b.allowOverCapacity)throw invalid('Cần xác nhận đồng ý nhận vượt chỉ tiêu.',409,'BULK_OVER_CAPACITY_CONFIRMATION_REQUIRED');
  if(!(await bulkAcceptanceSchemaReady(c)).rows[0].ready)
   throw invalid('Database chưa đồng bộ schema nhận OJT hàng loạt. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'BULK_ACCEPTANCE_MIGRATION_REQUIRED');
  await setBulkCompanyContext(c, [String(companyId)]);
  const notificationIds: number[] = [];
  for(const candidateId of candidateIds)await decision(candidateId,{decision:'ACCEPTED',reason},actor,{client:c,companyApproval:true,notificationIds});
  await notifyCoordination(c,notificationIds,'ACCEPTED');
  const response={...result,acceptedCount:candidateIds.length};
  await audit(c,actor.userId,'Enterprises',companyId,'ENTERPRISE_BULK_ACCEPT',null,response,reason!);
  return response;
 },undefined,{advisoryLock:'academic-calendar'});
}
