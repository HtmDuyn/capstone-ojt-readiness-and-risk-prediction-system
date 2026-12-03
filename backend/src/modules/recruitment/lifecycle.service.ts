import { carryForwardFunctionExists, extendRecruitmentCampaign, saveRecruitmentSchedule, extendRegistrationWindow, extendPostDeadline } from './lifecycle.repository';
import { academicTransaction } from '../academic/academic-transaction.service';
import { audit } from '../system/audit.repository';
import { inputObject, invalid } from '../students/student.validation';
import { windowRecord } from './recruitment-record.service';
import { windowApi } from './recruitment.mapper';
import { extendedSchedule } from './extension-policy';
import type { PoolClient } from 'pg';
import { actualPeriod } from '../academic/workflow-policy';
import { assertNoRoundOverlap, assertRoundWithinSemester, assertRecruitmentPeriodActive } from './round-schedule.policy';

export async function requireLifecycleSchema(c:PoolClient){
 if(!(await carryForwardFunctionExists(c)).rows[0].ready)
  throw invalid('Database chưa đồng bộ schema gia hạn đợt OJT. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'RECRUITMENT_MIGRATION_REQUIRED');
}
export async function extendWindow(id:number,body:unknown,actor:number){
 const b=inputObject(body,['postingEndsAt','applicationEndsAt','resultsEndsAt']);
 return academicTransaction(async c=>{
  await requireLifecycleSchema(c);
  const before=await windowRecord(c,id),after=extendedSchedule(before,b);
  const period=await actualPeriod(c,before.AcademicPeriodID);
  assertRecruitmentPeriodActive(period);
  assertRoundWithinSemester(period,new Date(after.StartsAt),new Date(after.EndsAt));
  await assertNoRoundOverlap(c,before.AcademicPeriodID,before.OJTSemesterID,new Date(after.StartsAt),new Date(after.EndsAt),id);
  await extendRecruitmentCampaign(c, [before.CampaignID,after.EndsAt]);
  await saveRecruitmentSchedule(c, [id,after.PostingEndsAt,after.ApplicationEndsAt,after.ResultsEndsAt,actor]);
  await extendRegistrationWindow(c, [id,after.ApplicationEndsAt]);
  await extendPostDeadline(c, [id,after.ApplicationEndsAt]);
  await audit(c,actor,'RecruitmentWindows',id,'EXTEND_PHASES',before,after,'Gia hạn giai đoạn đang mở.');
  return {...windowApi(await windowRecord(c,id)),notificationsCreated:0};
 });
}
