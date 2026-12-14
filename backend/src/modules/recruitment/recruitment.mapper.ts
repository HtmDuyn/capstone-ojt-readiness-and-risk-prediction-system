import type { Row } from '../ojt-registration/windows/window.types';
import { currentRoundPhase,hasPhaseSchedule,phaseIsOpen,roundActions } from './windows/round-policy';

export const windowApi=(w:Row)=>({id:w.WindowID,ojtSemesterId:w.OJTSemesterID,academicPeriodId:w.AcademicPeriodID,periodCode:w.PeriodCode,
 periodName:w.PeriodName,officialOjtSemesterId:w.OfficialOJTSemesterID,officialSemesterName:w.OfficialSemesterName,
 name:w.Name,startsAt:w.StartsAt,endsAt:w.EndsAt,status:w.Status,
 campaignId:w.CampaignID,roundNumber:w.RoundNumber,currentPhase:currentRoundPhase(w),...roundActions(w),
 postingStartsAt:w.PostingStartsAt,postingEndsAt:w.PostingEndsAt,applicationStartsAt:w.ApplicationStartsAt,applicationEndsAt:w.ApplicationEndsAt,
 resultsStartsAt:w.ResultsStartsAt,resultsEndsAt:w.ResultsEndsAt,
 canPost:hasPhaseSchedule(w)?phaseIsOpen(w,'POSTING'):currentRoundPhase(w)==='OPEN',
 canApply:hasPhaseSchedule(w)?phaseIsOpen(w,'APPLICATION'):currentRoundPhase(w)==='OPEN',
 canRespond:hasPhaseSchedule(w)?phaseIsOpen(w,'RESULTS'):w.Status==='OPEN'&&!w.ResultsFinalizedAt,

 resultsFinalizedAt:w.ResultsFinalizedAt,resultsSummary:w.ResultsSummary,
 accepting:w.Status==='OPEN'&&new Date(w.StartsAt)<=new Date(w.DatabaseNow)&&new Date(w.EndsAt)>new Date(w.DatabaseNow)&&!['CLOSED','ARCHIVED'].includes(w.PeriodStatus),
 createdAt:w.CreatedAt,updatedAt:w.UpdatedAt});

export const postApi=(p:Row)=>({id:p.PostID,ojtSemesterId:p.OJTSemesterID,windowId:p.WindowID,academicPeriodId:p.AcademicPeriodID,periodCode:p.PeriodCode,
 sourcePostId:p.SourcePostID??null,
 companyId:p.EnterpriseID,companyName:p.CompanyName,title:p.Title,content:p.Content,benefits:p.Benefits,
 applicationInstructions:p.ApplicationInstructions,status:p.Status==='PUBLISHED'&&p.DeadlineAt&&new Date(p.DeadlineAt).getTime()<=Date.now()?'CLOSED':p.Status,deadlineAt:p.DeadlineAt,publishedAt:p.PublishedAt,
 reviewReason:p.ReviewReason,reviewedAt:p.ReviewedAt,positions:p.positions,createdAt:p.CreatedAt,updatedAt:p.UpdatedAt});
