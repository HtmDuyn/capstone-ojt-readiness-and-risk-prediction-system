import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import type { Row } from '../../ojt-registration/windows/window.types';
import { windowApi } from '../../recruitment/recruitment.mapper';
import { currentRoundPhase,hasPhaseSchedule,phaseIsOpen } from '../../recruitment/windows/round-policy';
import { activeStudentRegistrationRow,enterpriseRecruitmentDeadline } from './enterprise-recruitment.repository';
export { activeStudentRegistration,enterpriseWindowSelect } from './enterprise-recruitment.repository';

// A scoped student registration window represents the existing bulk OJT intake.
// Use the same semester and actual opening interval, not just Status='OPEN'.
export function canCreateEnterprisePost(w: Row) {
  const recruitmentActive = w.Status === 'OPEN' && new Date(w.StartsAt) <= new Date(w.DatabaseNow)
    && new Date(w.EndsAt) > new Date(w.DatabaseNow);
  return (w.CalendarStatus === 'ACTIVE' || recruitmentActive)
    && w.Kind === 'SEMESTER' && w.LinkedPeriodID === w.AcademicPeriodID;
}

export function enterpriseWindowApi(w: Row) {
  const canCreate = canCreateEnterprisePost(w);
  const window = {...windowApi(w), periodStatus:w.CalendarStatus === 'PLANNED' && canCreate ? 'ACTIVE' : w.CalendarStatus, canCreate};
  if(w.CampaignID){
    const posting=canCreate && (hasPhaseSchedule(w)?phaseIsOpen(w,'POSTING'):currentRoundPhase(w)==='OPEN');
    return {...window,accepting:posting,canEdit:posting,postingDeadlineAt:w.PostingEndsAt??w.EndsAt,
      deadlineManagedBy:'QHDN',studentRegistrationWindow:null,editLockCode:posting?null:'RECRUITMENT_PHASE_CLOSED'};
  }
  const accepting = canCreate && window.accepting;
  return {...window,accepting,canEdit:accepting && !w.StudentRegistrationWindow,
    postingDeadlineAt:w.EndsAt,deadlineManagedBy:'QHDN',
    studentRegistrationWindow:w.StudentRegistrationWindow ?? null,
    editLockCode:w.StudentRegistrationWindow ? 'RECRUITMENT_EDIT_LOCKED_BY_OJT_REGISTRATION' : null};
}

export function isUnpublishedEnterpriseDraft(post: Row) {
  return post.Status === 'DRAFT' && !post.PublishedAt && !post.ArchivedAt;
}

export function enterprisePostActions(post: Row, window?: ReturnType<typeof enterpriseWindowApi>) {
  const draft = isUnpublishedEnterpriseDraft(post);
  const editable = !!window && draft;
  const posting = !!window?.accepting && !!window.canEdit;
  return {
    canEdit: editable,
    canDelete: post.Status === 'DRAFT',
    canPublish: editable && posting,
  };
}

export async function assertNoStudentRegistration(c: PoolClient, semesterId: number) {
  // Caller holds academic-calendar, the same transaction lock used when QHDN
  // opens/closes OJT registration windows. Registration opening cannot race this check.
  const active = await activeStudentRegistrationRow(c,semesterId);
  if (active) throw invalid('Đã hết thời gian đăng tin: sinh viên đang đăng ký hoặc xét tuyển. Bạn vẫn có thể chỉnh sửa và lưu tin nháp.',409,'RECRUITMENT_EDIT_LOCKED_BY_OJT_REGISTRATION');
}

export async function recruitmentDeadline(c: PoolClient, w: Row, before: Row | null, publishing: boolean) {
  if(w.CampaignID)return w.ApplicationEndsAt??w.EndsAt;
  // Existing deadlines belong to QHDN. Do not validate them against the separate
  // enterprise intake deadline or rewrite them during content/position changes.
  if (before && (!publishing || (before.DeadlineAt && new Date(before.DeadlineAt) > new Date(w.DatabaseNow)))) return before.DeadlineAt;
  // QHDN's student application period controls application expiry. Before one
  // is configured, use the linked semester's end so a newly published vacancy is visible.
  const deadline = await enterpriseRecruitmentDeadline(c,w.OJTSemesterID);
  if (publishing && (!deadline || deadline <= new Date(w.DatabaseNow))) throw invalid('Học kỳ không còn thời hạn tuyển dụng khả dụng.',409,'RECRUITMENT_PERIOD_UNAVAILABLE');
  return deadline;
}
