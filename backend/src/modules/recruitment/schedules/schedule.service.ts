import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { actualPeriod } from '../../academic/calendar/pathway.service';
import { audit } from '../../system/audit.repository';
import { windowRecord } from '../recruitment-record.service';
import { windowApi } from '../recruitment.mapper';
import { assertNoRoundOverlap,assertRecruitmentPeriodActive,assertRoundWithinSemester } from '../windows/round-schedule.policy';
import { editedSchedule,scheduleColumns,schedulePermissions } from './schedule-policy';
import * as scheduleRepo from './schedule.repository';

export async function requireScheduleEditingSchema(c:PoolClient) {
 if(!(await scheduleRepo.scheduleSchemaReady(c)))
  throw invalid('Database chưa đồng bộ schema lịch QHDN. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'RECRUITMENT_MIGRATION_REQUIRED');
}

export async function editWindowSchedule(id:number,body:unknown,actor:number) {
 const b=inputObject(body,['name','reason',...Object.keys(scheduleColumns)]);
 const reason=requiredText(b.reason,'reason',2000),name=requiredText(b.name,'name',150);
 return academicTransaction(async c=>{
  await requireScheduleEditingSchema(c);
  const before=await windowRecord(c,id),after=editedSchedule(before,b);
  const period=await actualPeriod(c,before.AcademicPeriodID);
  assertRecruitmentPeriodActive(period);
  assertRoundWithinSemester(period,new Date(after.StartsAt),new Date(after.EndsAt));
  await assertNoRoundOverlap(c,before.AcademicPeriodID,before.OJTSemesterID,new Date(after.StartsAt),new Date(after.EndsAt),id);
  await scheduleRepo.enableScheduleEdit(c);
  await scheduleRepo.expandCampaignWindow(c,before.CampaignID,after.StartsAt,after.EndsAt);
  await scheduleRepo.updateRecruitmentWindow(c,id,name,after,actor);
  await scheduleRepo.updateIntakeWindow(c,id,name,after.ApplicationStartsAt,after.ApplicationEndsAt);
  await scheduleRepo.updatePostDeadline(c,id,after.ApplicationEndsAt);
  await scheduleRepo.syncCampaignWindow(c,before.CampaignID);
  const updated=await windowRecord(c,id);
  await audit(c,actor,'RecruitmentWindows',id,'EDIT_SCHEDULE',before,updated,reason);
  return {...windowApi(updated),...schedulePermissions(updated)};
 });
}

export async function deleteDraftWindow(id:number,actor:number) {
 const reason='Xóa đợt tuyển dụng chưa mở.';
 return academicTransaction(async c=>{
  await requireScheduleEditingSchema(c);
  const before=await windowRecord(c,id);
  if(!schedulePermissions(before).canDelete)throw invalid('Chỉ xóa đợt chưa từng mở. Đợt đang mở hoặc đã mở không được xóa.',409,'RECRUITMENT_DELETE_LOCKED');
  const linked=await scheduleRepo.draftWindowUsed(c,id);
  if(linked)throw invalid('Đợt đã có dữ liệu liên quan, không được xóa.',409,'RECRUITMENT_WINDOW_IN_USE');
  await scheduleRepo.enableScheduleEdit(c);
  await scheduleRepo.deleteIntakeWindow(c,id);
  await scheduleRepo.deleteRecruitmentWindow(c,id);
  const remaining=await scheduleRepo.remainingCampaignDates(c,before.CampaignID);
  if(remaining.start)await scheduleRepo.setCampaignDates(c,before.CampaignID,remaining.start,remaining.end);
  else await scheduleRepo.deleteCampaign(c,before.CampaignID);
  await audit(c,actor,'RecruitmentWindows',id,'DELETE_DRAFT',before,null,reason);
  return {id,deleted:true};
 });
}
