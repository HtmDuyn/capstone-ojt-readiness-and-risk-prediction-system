import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { insertInAppNotices,insertNoticeEmails } from '../modules/accounts/notifications/notification-write.repository';
import { encryptEmail } from '../modules/imports/email-delivery/email.crypto';
import type { EmailContent } from './account-email';
import type { NoticeGuard } from './notification.types';
export type { NoticeGuard } from './notification.types';

type Notice = {
  title: string; text: string; entityType: string; entityId: number; eventKey: string;
  expiresAt: Date; guard?: NoticeGuard; emailContent?: EmailContent;
};

type Recipient = { userId: number; email?: string | null };

export function noticeFingerprint(row: Record<string, any>) {
  const fields = ['Name', 'Status', 'StartsAt', 'EndsAt', 'PostingStartsAt', 'PostingEndsAt',
    'ApplicationStartsAt', 'ApplicationEndsAt', 'ResultsStartsAt', 'ResultsEndsAt', 'Scope', 'OJTSemesterID'];
  return createHash('sha256').update(JSON.stringify(fields.map(key => {
    const value = row[key];
    return value == null ? null : key.endsWith('At') ? new Date(value).toISOString() : value;
  }))).digest('hex');
}

export async function queueNotices(client: PoolClient, recipients: Recipient[], notice: Notice) {
  if (!recipients.length) return [];
  const eventKeys = recipients.map(({ userId }) =>
    createHash('sha256').update(`${userId}:${notice.eventKey}`).digest('hex'));
  const { rows } = await insertInAppNotices(client, [recipients.map(recipient => recipient.userId), notice.title.slice(0, 200), notice.text,
      notice.entityType, notice.entityId, eventKeys]);
  const emailByUser = new Map(recipients.map(({ userId, email }) => [userId, email?.trim().toLowerCase()]));
  const deliveries = rows.flatMap(({ UserID }) => {
    const email = emailByUser.get(UserID);
    return email ? [{ userId: UserID, email }] : [];
  });
  const emails = deliveries.length
    ? (await insertNoticeEmails(client, [deliveries.map(d => d.userId), deliveries.map(d => d.email),
        encryptEmail({ ...(notice.emailContent ?? { subject: notice.title, text: notice.text }), guard: notice.guard }), notice.expiresAt])).rows
    : [];
  const emailIdByUser = new Map(emails.map(row => [row.UserID, row.emailId]));
  return rows.map(row => ({ ...row, emailId: emailIdByUser.get(row.UserID) }));
}

export async function queueNotice(client: PoolClient, input: Notice & Recipient) {
  const [notice] = await queueNotices(client, [input], input);
  return notice?.NotificationID ?? null;
}
