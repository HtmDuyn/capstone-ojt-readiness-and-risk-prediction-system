import { scheduleAccountEmailDelivery } from '../../../shared/email-wakeup';
import { retryFailedAccountEmail } from './account-email.repository';

const fail = (message: string, statusCode = 400, errorCode = 'INVALID_IMPORT') =>
  Object.assign(new Error(message), { statusCode, errorCode });

export const resendFailedAccountEmail = async (body: unknown, requestQuery: Record<string, unknown>) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'email') || Object.keys(requestQuery).length) {
    throw fail('Provide only email in a JSON object body.');
  }
  const email = typeof (body as { email?: unknown }).email === 'string'
    ? (body as { email: string }).email.trim().toLowerCase()
    : '';
  if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail('A valid email is required.');
  const emailId = await retryFailedAccountEmail(email);
  if (!emailId) throw fail('Only unexpired failed emails can be retried.', 409, 'EMAIL_NOT_RETRYABLE');
  scheduleAccountEmailDelivery();
  return { emailId, email };
};
