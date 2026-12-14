import { readTransaction } from '../../../database/read-transaction';
import { inputError as invalid } from '../../../shared/errors';
import { enumValue,inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { ensureNextOjtSemester, ensureOjtSemesterForPeriod } from '../../academic/calendar/ojt-semester-link';
import { actualPeriod } from '../../academic/calendar/pathway.service';
import { audit } from '../../system/audit.repository';
import { notifyRecruitmentCreated } from '../notifications/notification.service';
import { windowRecord } from '../recruitment-record.service';
import { windowApi } from '../recruitment.mapper';
import { type Row } from '../recruitment.repository';
import { extendWindow,requireLifecycleSchema } from '../schedules/lifecycle.service';
import { futureScheduleMessage,scheduleColumns,scheduleDate,scheduleFieldError,schedulePermissions,validatePhaseOrder } from '../schedules/schedule-policy';
import { requireScheduleEditingSchema } from '../schedules/schedule.service';
import { expireRecruitmentResponses,requireRecruitmentSchema,requireThreePhaseSchema } from './round-policy';
import { assertNoRoundOverlap,assertRoundWithinSemester,requireMultiRoundSchema } from './round-schedule.policy';
import * as windowRepo from './window.repository';

export function validateCampaignSchedule(body:Row) {
 const start=scheduleDate(body.startsAt,'postingStartsAt'),end=scheduleDate(body.endsAt,'resultsEndsAt');
 if(end<=start)throw scheduleFieldError('resultsEndsAt','Ngày kết thúc đợt OJT phải sau ngày bắt đầu.');
 if(!Array.isArray(body.rounds)||body.rounds.length!==1)throw invalid('Mỗi lần tạo một đợt tuyển dụng với đầy đủ ba hạn.',400,'RECRUITMENT_SINGLE_ROUND_REQUIRED');
 const rounds=body.rounds.map((value:unknown)=>{
  const keys=Object.keys(scheduleColumns) as (keyof typeof scheduleColumns)[];
  const r=inputObject(value,['name',...keys]);
  const times=Object.fromEntries(keys.map(key=>[key,scheduleDate(r[key],key)])) as Record<keyof typeof scheduleColumns,Date>;
  const {postingStartsAt:ps,postingEndsAt:pe,applicationStartsAt:as,applicationEndsAt:ae,resultsStartsAt:rs,resultsEndsAt:re}=times;
  validatePhaseOrder(times);
  return {name:requiredText(r.name,'round.name',150),start:ps,end:re,
   postingStartsAt:ps,postingEndsAt:pe,applicationStartsAt:as,applicationEndsAt:ae,resultsStartsAt:rs,resultsEndsAt:re};
 });
 rounds.forEach((r,i)=>{
  if(r.end<=r.start||r.start<start||r.end>end)throw invalid('Mỗi đợt con phải có thời hạn hợp lệ và nằm trong đợt OJT tổng.');
  if(i&&r.start<rounds[i-1].end)throw invalid('Các đợt con phải theo thứ tự và không trùng thời gian.',400,'RECRUITMENT_WINDOW_CONFLICT');
 });
 return {start,end,rounds};
}

export async function listWindows(params: Row) {
 const period=params.academicPeriodId===undefined?null:positiveId(params.academicPeriodId,'academicPeriodId');
 const openingPeriod=params.openingAcademicPeriodId===undefined?null:positiveId(params.openingAcademicPeriodId,'openingAcademicPeriodId');
 return readTransaction(async c=>{
  await requireRecruitmentSchema(c);
  const rows=await windowRepo.windowRows(c,period,openingPeriod);
  const campaigns=await windowRepo.campaignRows(c,period,openingPeriod);
  return {campaigns,items:rows.map(w=>({...windowApi(w),...schedulePermissions(w),serverNow:w.DatabaseNow,campaignName:w.CampaignName,pendingCount:w.PendingCount})),total:rows.length};
 });
}

export async function saveWindow(body:unknown,actor:number,id?:number) {
 if(id&&body&&typeof body==='object'&&['postingEndsAt','applicationEndsAt','resultsEndsAt'].some(key=>key in body))return extendWindow(id,body,actor);
 const b=inputObject(body,id?['name','status','reason']:['academicPeriodId','name','startsAt','endsAt','rounds','reason','supplemental']);
 const reason=requiredText(b.reason??(id?undefined:'Tạo đợt tuyển dụng với ba hạn.'),'reason',2000);
 return academicTransaction(async c=>{
  await requireRecruitmentSchema(c);
  if(id){
   const old=await windowRecord(c,id);
   if(old.ResultsFinalizedAt)throw invalid('Đợt đã chốt tổng hợp không thể thay đổi.',409);
   const status=b.status===undefined?old.Status:enumValue(b.status,['OPEN','CLOSED'],'status');
   if(status==='OPEN'){
    await requireMultiRoundSchema(c);
    if(old.Kind!=='SEMESTER'||old.LinkedPeriodID!==old.AcademicPeriodID)
     throw invalid('Học kỳ hoặc liên kết kỳ OJT không còn khả dụng.',409,'RECRUITMENT_PERIOD_UNAVAILABLE');
    if(old.CalendarStatus!=='ACTIVE')
     throw invalid('Chỉ mở đợt tuyển dụng trong học kỳ đang diễn ra.',409,'RECRUITMENT_PERIOD_NOT_ACTIVE');
    const period=await actualPeriod(c,old.AcademicPeriodID);
    assertRoundWithinSemester(period,new Date(old.StartsAt),new Date(old.EndsAt));
    await assertNoRoundOverlap(c,old.AcademicPeriodID,old.OJTSemesterID,new Date(old.StartsAt),new Date(old.EndsAt),id);
    if (!old.OfficialOJTSemesterID) await windowRepo.setRoundOfficialSemester(c,id,await ensureNextOjtSemester(c,old.AcademicPeriodID));
   }
   if(status==='OPEN'&&old.Status!=='OPEN'){
    if(old.Status==='CLOSED'||new Date(old.EndsAt)<=old.DatabaseNow)throw invalid('Đợt đã đóng hoặc đã hết thời hạn.',409);
   }
   await windowRepo.updateWindowState(c,id,b.name===undefined?old.Name:requiredText(b.name,'name',150),status,actor);
   await windowRepo.syncIntakeState(c,id,status);
   if(status==='OPEN'&&old.Status!=='OPEN'&&old.PostingStartsAt&&new Date(old.PostingStartsAt)<=old.DatabaseNow){
    await requireLifecycleSchema(c);
    await windowRepo.carryForwardPosts(c,id);
   }
   const after=await windowRecord(c,id);await audit(c,actor,'RecruitmentWindows',id,'UPDATE',old,after,reason);
   return windowApi(after);
  }
  const periodId=positiveId(b.academicPeriodId,'academicPeriodId'),period=await actualPeriod(c,periodId);
  if(period.Kind!=='SEMESTER'||period.CalendarStatus!=='ACTIVE')throw invalid('Chỉ tạo đợt tuyển dụng trong học kỳ chính đang diễn ra.',409,'RECRUITMENT_PERIOD_NOT_ACTIVE');
  const semesterId=await ensureOjtSemesterForPeriod(c,periodId);
  const officialSemesterId=await ensureNextOjtSemester(c,periodId);
  const campaignName=requiredText(b.name,'name',150);
  if(b.supplemental!==undefined&&typeof b.supplemental!=='boolean')throw invalid('supplemental must be boolean.');
  await requireMultiRoundSchema(c);
  await requireThreePhaseSchema(c);
  await requireLifecycleSchema(c);
  const schedule=validateCampaignSchedule(b);
  if(schedule.rounds.some(r=>+r.applicationEndsAt===+r.resultsEndsAt||+r.resultsStartsAt!==+r.applicationStartsAt))await requireScheduleEditingSchema(c);
  assertRoundWithinSemester(period,schedule.start,schedule.end);
  const databaseNow=await windowRepo.databaseClock(c);
  if(schedule.start<=databaseNow)throw scheduleFieldError('postingStartsAt',futureScheduleMessage(databaseNow));
  await assertNoRoundOverlap(c,periodId,semesterId,schedule.start,schedule.end);
  // Reuse the semester's campaign. The calendar lock serializes bounds updates
  // and round numbering so simultaneous requests cannot reserve the same slot.
  let campaign=await windowRepo.lockedCampaign(c,semesterId);
  if(campaign){
   await windowRepo.enableScheduleEdit(c);
   campaign=await windowRepo.expandCampaign(c,campaign.CampaignID,schedule.start,schedule.end);
  }else campaign=await windowRepo.createCampaign(c,semesterId,campaignName,actor,schedule.start,schedule.end);
  // The QHDN list includes every round opened in this academic period, even
  // when it recruits for a different OJT semester. Preserve campaign uniqueness too.
  const roundNumber=await windowRepo.nextRoundNumber(c,campaign.CampaignID,periodId);
  const createdByQhdn=await windowRepo.qhdnActor(c,actor);
  const children=[];
  for(const r of schedule.rounds){
   const row=await windowRepo.createWindow(c,periodId,semesterId,r,actor,campaign.CampaignID,roundNumber,officialSemesterId);
   await windowRepo.createIntakeWindow(c,periodId,semesterId,r,actor,row.WindowID);
   const after=await windowRecord(c,row.WindowID);children.push(windowApi(after));
   if(createdByQhdn)await notifyRecruitmentCreated(c,after);
   await audit(c,actor,'RecruitmentWindows',row.WindowID,'CREATE',null,after,reason);
  }
  await audit(c,actor,'RecruitmentCampaigns',campaign.CampaignID,roundNumber>1?'ADD_ROUND':'CREATE',null,{...campaign,rounds:children},reason);
  return {id:campaign.CampaignID,name:campaign.Name,startsAt:campaign.StartsAt,endsAt:campaign.EndsAt,rounds:children};
 });
}

export async function finalizeWindow(id:number,body:unknown,actor:number){
 const reason=requiredText(inputObject(body,['reason']).reason,'reason',2000);
 return academicTransaction(async c=>{
  await requireRecruitmentSchema(c);
  const old=await windowRecord(c,id);
  if(old.ResultsFinalizedAt)return {...windowApi(old),replayed:true};
  if(old.DatabaseNow<new Date(old.EndsAt))throw invalid('Chỉ chốt tổng hợp sau khi đợt đã kết thúc.',409);
  await expireRecruitmentResponses(c);
  const summary=await windowRepo.responseSummary(c,id);
  await windowRepo.finalizeWindow(c,id,actor,summary);
  await windowRepo.closeIntakeWindow(c,id);
  const after=await windowRecord(c,id);await audit(c,actor,'RecruitmentWindows',id,'FINALIZE_RESULTS',old,after,reason);return windowApi(after);
 });
}
