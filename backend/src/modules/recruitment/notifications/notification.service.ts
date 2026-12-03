import type { PoolClient } from 'pg';
import { noticeFingerprint,queueNotices,type NoticeGuard } from '../../../shared/notification.service';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { databaseNoticeTime,enterpriseNoticeUserExists,findDueRegistrationNotices,findEnterpriseNoticeRecipients,findGuardedWindow,findStudentNoticeRecipients } from './notification.repository';

type Row = Record<string, any>;

const format = (value: unknown) => new Date(value as string).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

const scheduleStatus: Record<string, string> = { DRAFT: 'Dự kiến, chưa mở', OPEN: 'Đã mở theo lịch', CLOSED: 'Đã đóng' };

const recruitmentCreatedPrefix = 'Lịch tuyển dụng OJT mới: ';

export async function notifyRecruitmentCreated(client: PoolClient, row: Row) {
  const recipients = (await findEnterpriseNoticeRecipients(client))
    .rows.map(({ UserID, Email }) => ({ userId: UserID, email: Email }));
  const text = `Đợt: ${row.Name}.\nBắt đầu: ${format(row.StartsAt)}.\nHạn đăng tin: ${format(row.PostingEndsAt ?? row.EndsAt)}.\nHạn ứng tuyển: ${format(row.ApplicationEndsAt ?? row.EndsAt)}.\nHạn phản hồi: ${format(row.ResultsEndsAt ?? row.EndsAt)}.`;
  const created = await queueNotices(client, recipients, {
    title: recruitmentCreatedPrefix + row.Name, text,
    entityType: 'RECRUITMENT_WINDOW', entityId: row.WindowID, expiresAt: new Date(row.EndsAt),
    eventKey: `recruitment:${row.WindowID}:CREATED`,
    guard: { table: 'RecruitmentWindows', id: row.WindowID, event: 'CREATED',
      fingerprint: noticeFingerprint({ ...row, Status: undefined }) },
  });
  return created.length;
}

export async function notifyRegistrationSchedule(client: PoolClient, row: Row, prefix: string,
  event = 'SCHEDULE', expiresAt = new Date(row.EndsAt)) {
  const scope = row.Scope ?? {};
  const recipients = (await findStudentNoticeRecipients(client, [row.OJTSemesterID, scope.studentIds ?? null, scope.programIds ?? null, scope.cohortIds ?? null,
      scope.majorIds ?? null, scope.groupCodes ?? null])).rows.map(({ UserID, Email }) => ({ userId: UserID, email: Email }));
  const fingerprint = noticeFingerprint(row);
  const created = await queueNotices(client, recipients, {
    title: prefix + row.Name,
    text: `Đợt đăng ký: ${row.Name}.\nBắt đầu: ${format(row.StartsAt)}.\nHạn đăng ký: ${format(row.EndsAt)}.\nTrạng thái: ${scheduleStatus[row.Status] ?? row.Status}.`,
    entityType: 'OJT_REGISTRATION_WINDOW', entityId: row.WindowID,
    eventKey: `registration:${row.WindowID}:${event}:${fingerprint}`, expiresAt,
    guard: { table: 'OJTRegistrationWindows', id: row.WindowID, fingerprint },
  });
  return created.length;
}

// Read the current schedule immediately before sending so old queued deadlines
// are retired after an edit, closure or deletion.
export async function scheduleEmailIsCurrent(guard: NoticeGuard, userId: number, subject: string) {
  if (!['RecruitmentWindows', 'OJTRegistrationWindows'].includes(guard.table)) return false;
  // Pending messages from older versions may contain reminders or schedule edits.
  if (guard.table === 'RecruitmentWindows') {
    if (guard.event !== 'CREATED' && !subject.startsWith(recruitmentCreatedPrefix)) return false;
    const { rows } = await enterpriseNoticeUserExists([userId]);
    if (!rows.length) return false;
  }
  const row = (await findGuardedWindow(guard, [guard.id])).rows[0];
  if (guard.table === 'RecruitmentWindows' && guard.event === 'CREATED')
    return !!row && row.Status !== 'CLOSED' && noticeFingerprint({ ...row, Status: undefined }) === guard.fingerprint;
  return !!row && noticeFingerprint(row) === guard.fingerprint;
}

export async function queueDueDeadlineNotices() {
  try { return await academicTransaction(async client => {
    const now = (await databaseNoticeTime(client)).rows[0].now;
    let created = 0;
    const registrations = (await findDueRegistrationNotices(client, [now])).rows;
    for (const row of registrations) {
      created += await notifyRegistrationSchedule(client, row, 'Lịch đăng ký OJT: ');
      if (new Date(row.StartsAt) <= now && new Date(row.EndsAt).getTime() - new Date(now).getTime() <= 86400000)
        created += await notifyRegistrationSchedule(client, row, 'Sắp hết hạn đăng ký OJT: ', 'REMINDER');
    }
    return created;
  }, undefined, 'try'); }
  catch (error) {
    const failure = error as {code?: string;errorCode?: string};
    if (failure.code === '55P03' || failure.errorCode === 'ACADEMIC_CALENDAR_BUSY') return 0;
    throw error;
  }
}
