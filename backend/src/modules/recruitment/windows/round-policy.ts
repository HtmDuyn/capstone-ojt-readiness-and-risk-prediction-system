import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import type { Row } from '../recruitment.repository';
import * as recruitmentRepo from '../recruitment.repository';

export async function recruitmentSchemaReady(c: PoolClient): Promise<boolean> {
  return recruitmentRepo.recruitmentSchemaReady(c);
}

export async function requireRecruitmentSchema(c: PoolClient) {
  if(!await recruitmentSchemaReady(c))throw invalid('Database chưa đồng bộ schema đợt tuyển dụng. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'RECRUITMENT_MIGRATION_REQUIRED');
}

export function hasPhaseSchedule(w: Row): boolean {
 return ['PostingStartsAt','PostingEndsAt','ApplicationStartsAt','ApplicationEndsAt','ResultsStartsAt','ResultsEndsAt'].every(key=>w[key]!=null);
}

export function phaseIsOpen(w: Row, action:'POSTING'|'APPLICATION'|'RESULTS'): boolean {
 const now=new Date(w.DatabaseNow).getTime();
 if(w.Status!=='OPEN'||w.ResultsFinalizedAt)return false;
 if(['CLOSED','ARCHIVED'].includes(w.PeriodStatus))return false;
 if(w.Kind!==undefined&&(w.Kind!=='SEMESTER'||w.LinkedPeriodID!==w.AcademicPeriodID))return false;
 const [start,end]=action==='POSTING'?['PostingStartsAt','PostingEndsAt']:action==='APPLICATION'?['ApplicationStartsAt','ApplicationEndsAt']:['ResultsStartsAt','ResultsEndsAt'];
 return now>=new Date(w[start]).getTime()&&now<new Date(w[end]).getTime();
}

export async function requireThreePhaseSchema(c: PoolClient) {
 if(!await recruitmentRepo.responseExpiryReady(c))
  throw invalid('Database chưa đồng bộ schema đợt tuyển dụng ba giai đoạn. Script chuẩn nằm tại db/database; chạy script sẽ khởi tạo lại các bảng ứng dụng.',503,'RECRUITMENT_MIGRATION_REQUIRED');
}

export async function expireRecruitmentResponses(c: PoolClient) {
 if(await recruitmentRepo.responseExpiryReady(c))await recruitmentRepo.expireResponses(c);
}

export function currentRoundPhase(w: Row): string {
 if(!w.CampaignID)return 'LEGACY';
 if(w.ResultsFinalizedAt)return 'FINALIZED';
 const now=new Date(w.DatabaseNow).getTime();
 if(now>=new Date(w.EndsAt).getTime())return 'ENDED';
 if(w.Status==='CLOSED')return 'CLOSED';
 if(w.Status!=='OPEN')return 'DRAFT';
 if(hasPhaseSchedule(w)){
  if(phaseIsOpen(w,'POSTING')&&phaseIsOpen(w,'APPLICATION'))
   return phaseIsOpen(w,'RESULTS')?'POSTING_AND_APPLICATION_AND_RESULTS':'POSTING_AND_APPLICATION';
  if(phaseIsOpen(w,'POSTING'))return 'POSTING';
  if(phaseIsOpen(w,'APPLICATION')&&phaseIsOpen(w,'RESULTS'))return 'APPLICATION_AND_RESULTS';
  if(phaseIsOpen(w,'APPLICATION'))return 'APPLICATION';
  if(phaseIsOpen(w,'RESULTS'))return 'RESULTS';
  return now<new Date(w.StartsAt).getTime()?'SCHEDULED':'BETWEEN_PHASES';
 }
 return now<new Date(w.StartsAt).getTime()?'SCHEDULED':'OPEN';
}

export function roundActions(w: Row) {
 const now=new Date(w.DatabaseNow).getTime();
 let openBlockedReason:string|null=null;
 if(w.ResultsFinalizedAt)openBlockedReason='Đợt đã chốt tổng hợp không thể mở lại.';
 else if(w.Status==='CLOSED')openBlockedReason='Đợt đã đóng không thể mở lại.';
 else if(w.Status==='OPEN')openBlockedReason='Đợt đã được mở.';
 else if(now>=new Date(w.EndsAt).getTime())openBlockedReason='Đợt đã hết thời hạn tuyển dụng.';
 else if(w.Kind!=='SEMESTER'||w.LinkedPeriodID!==w.AcademicPeriodID)
  openBlockedReason='Học kỳ hoặc liên kết kỳ OJT không còn khả dụng.';
 else if(w.CalendarStatus!=='ACTIVE')openBlockedReason='Chỉ mở đợt tuyển dụng trong học kỳ đang diễn ra.';
 return {canOpen:openBlockedReason===null,openBlockedReason,
  canFinalize:!w.ResultsFinalizedAt&&now>=new Date(w.EndsAt).getTime()};
}

// Existing rounds without phase dates retain their original interval.
export function assertRoundPhase(w: Row, action:'POSTING'|'APPLICATION'|'RESULTS') {
 if(!w.CampaignID)return;
 if(hasPhaseSchedule(w)){
  if(!phaseIsOpen(w,action))throw invalid('Thao tác nằm ngoài hạn '+({POSTING:'doanh nghiệp đăng tin',APPLICATION:'sinh viên ứng tuyển',RESULTS:'doanh nghiệp xét tuyển, phản hồi'}[action])+'.',409,'RECRUITMENT_PHASE_CLOSED');
  return;
 }
 if(action==='RESULTS'){
  if(w.ResultsFinalizedAt||w.Status==='DRAFT'||new Date(w.DatabaseNow)<new Date(w.StartsAt))
   throw invalid('Đợt chưa mở hoặc kết quả đã được chốt.',409,'RECRUITMENT_WINDOW_CLOSED');
 }else if(currentRoundPhase(w)!=='OPEN')throw invalid('Thao tác nằm ngoài thời gian đợt tuyển dụng con.',409,'RECRUITMENT_WINDOW_CLOSED');
}

export async function assertPostPhase(c: PoolClient, postId: number, phase: 'APPLICATION' | 'RESULTS') {
  const w = await recruitmentRepo.postRoundForUpdate(c,postId);
  if(w?.CampaignID&&(w.Kind!=='SEMESTER'||w.LinkedPeriodID!==w.AcademicPeriodID||['CLOSED','ARCHIVED'].includes(w.PeriodStatus)))
    throw invalid('Học kỳ tuyển dụng không còn khả dụng.',409,'RECRUITMENT_PERIOD_UNAVAILABLE');
  if (w) assertRoundPhase(w, phase);
  return !!w?.CampaignID;
}

export function assertOpen(w: Row) {
 if(w.Kind!=='SEMESTER'||w.LinkedPeriodID!==w.AcademicPeriodID||['CLOSED','ARCHIVED'].includes(w.PeriodStatus))
  throw invalid('The academic semester is unavailable or its OJT link changed.',409,'RECRUITMENT_PERIOD_UNAVAILABLE');
 if(w.Status!=='OPEN'||w.DatabaseNow<new Date(w.StartsAt)||w.DatabaseNow>=new Date(w.EndsAt))
  throw invalid('Recruitment intake is closed or outside its deadline.',409,'RECRUITMENT_WINDOW_CLOSED');
}
