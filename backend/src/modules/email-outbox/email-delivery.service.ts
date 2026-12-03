import { logger } from '../../config/logger';
import { mailConfig } from '../../config/mail';
import { createMailTransport } from '../../shared/mail-transport';
import { academicAlertEmailIsCurrent } from '../academic-reporting/notifications/notification.service';
import { decryptEmail,emailKey } from '../imports/email-delivery/email.crypto';
import { scheduleEmailIsCurrent } from '../recruitment/notifications/notification.service';
import * as outboxRepo from './email-outbox.repository';

export async function deliverEmails(options: { emailIds?: string[]; maxMessages?: number; deadlineAt?: number } = {}) {
  // Retire secrets even if SMTP is unavailable.
  await outboxRepo.retireInvalidEmails();
  let config;
  try { config = mailConfig(); }
  catch (error) {
    const code = String((error as {code?: string})?.code ?? 'MAIL_NOT_CONFIGURED').replace(/[^A-Za-z0-9_]/g, '').slice(0,80);
    console.error(`Email delivery is not configured. Code: ${code}. Pending email is retained.`);
    return 0;
  }
  emailKey();
  const transport = createMailTransport(config);
  let sent = 0;
  const attemptedIds: string[] = [];
  try {
    for (let i = 0; i < (options.maxMessages ?? 20); i++) {
      if (options.deadlineAt !== undefined && Date.now() >= options.deadlineAt) break;
      const e = await outboxRepo.leaseNextEmail(options.emailIds,attemptedIds);
      if (!e) break;
      attemptedIds.push(String(e.EmailID));
      try {
        if (e.Kind === 'ACADEMIC_ALERT' && !(await academicAlertEmailIsCurrent(e.EmailID))) {
          await outboxRepo.cancelEmail(e.EmailID);
          continue;
        }
        const message = decryptEmail(e.EncryptedPayload);
        if (message.guard && !(await scheduleEmailIsCurrent(message.guard, e.UserID, message.subject))) {
          await outboxRepo.cancelEmail(e.EmailID,true);
          continue;
        }
        await transport.send({ to: e.Recipient, subject: message.subject, text: message.text, html: message.html, reference: String(e.EmailID) });
        logger.info('Email accepted by provider.', {
          emailId: String(e.EmailID),
          provider: config.provider,
          runtime: process.env.RENDER === 'true' ? 'render' : 'non-render',
          pid: process.pid,
        });
        await outboxRepo.markEmailSent(e.EmailID);
        sent++;
      } catch (error: any) {
        // Never persist provider responses or email content: they may include credentials.
        const knownCodes = ['EAUTH', 'ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'ETLS', 'EENVELOPE',
          'EMESSAGE', 'EDNS', 'EMAIL_REJECTED', 'BREVO_FORBIDDEN', 'BREVO_RATE_LIMIT',
          'BREVO_UNAVAILABLE', 'BREVO_REJECTED', 'BREVO_INVALID_RESPONSE'];
        const errorCode = knownCodes.includes(error?.code) ? error.code : 'EMAIL_DELIVERY_FAILED';
        const responseCode = Number.isInteger(error?.responseCode) && error.responseCode >= 400 && error.responseCode <= 599
          ? error.responseCode : undefined;
        const lastError = responseCode ? `${errorCode}_${responseCode}` : errorCode;
        // Provider authentication, permissions and rate limits affect all recipients.
        // End this pass without exhausting attempts. The next pass can retry immediately.
        if (['EAUTH', 'BREVO_FORBIDDEN', 'BREVO_RATE_LIMIT'].includes(errorCode)) {
          await outboxRepo.retryEmail(e.EmailID,lastError,true);
          if (lastError !== e.LastError) {
            const guidance = errorCode === 'BREVO_RATE_LIMIT' ? 'Brevo rate limit reached.'
              : config.provider === 'brevo' ? 'Check the Brevo API key and transactional email permissions.'
                : 'Check SMTP authentication.';
            console.error(`Email delivery failed. EmailID=${e.EmailID}, provider=${config.provider}, code=${lastError}. ${guidance} Will retry on the next email worker run.`);
          }
          break;
        }
        await outboxRepo.retryEmail(e.EmailID,lastError,false);
        console.error(`Email delivery failed. EmailID=${e.EmailID}, code=${lastError}.`);
      }
    }
    await outboxRepo.expireDeliveryLeases();
  } finally { transport.close(); }
  return sent;
}
