import bcrypt from 'bcryptjs';
import { createHmac,randomInt,timingSafeEqual } from 'node:crypto';
import { authConfig } from '../../config/auth';
import { mailIsConfigured } from '../../config/mail';
import { scheduleAccountEmailDelivery } from '../../shared/email-wakeup';
import { inputError as invalid } from '../../shared/errors';
import { encryptEmail } from '../imports/email-delivery/email.crypto';
import { audit } from '../system/audit.repository';
import { withActiveAccount } from './account-reset-transaction.service';
import { cancelResetEmails,deleteUsedResetCode,findActiveResetCode,findValidResetDigest,incrementResetAttempts,queueSelfResetEmail,saveNewPassword,saveSelfResetCode } from './auth.repository';

function normalizeEmail(value: unknown) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw invalid('Vui lòng nhập email hợp lệ.');
  }
  return email;
}

function digestCode(userId: number, version: number, code: string) {
  return createHmac('sha256', authConfig.jwtSecret)
    .update(`password-reset:${userId}:${version}:${code}`)
    .digest();
}

export async function sendPasswordResetCode(value: unknown) {
  const email = normalizeEmail(value);
  if (!mailIsConfigured()
    || !/^https?:\/\//i.test(process.env.FRONTEND_LOGIN_URL ?? '')
    || !/^[a-f0-9]{64}$/i.test(process.env.EMAIL_OUTBOX_KEY ?? '')) {
    throw invalid('Dịch vụ gửi mã qua email hiện chưa khả dụng.', 503, 'RESET_NOT_CONFIGURED');
  }

  const queued = await withActiveAccount(email, async (client, account) => {
    const { rows: [previous] } = await findActiveResetCode(client, [account.UserID]);
    const sameAccount = previous?.AuthVersion === account.AuthVersion && previous.Recipient === email;
    const attempts = sameAccount && previous.active ? previous.Attempts : 0;
    if (sameAccount && (previous.recent || attempts >= 5)) return false;

    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const { rows: [reset] } = await saveSelfResetCode(client, [account.UserID, digestCode(account.UserID, account.AuthVersion, code), email, account.AuthVersion, attempts]);

    await cancelResetEmails(client, account.UserID);
    await queueSelfResetEmail(client, [account.UserID, account.Email, encryptEmail({
      subject: 'Mã đặt lại mật khẩu hệ thống OJT',
      text: `Mã đặt lại mật khẩu của bạn là ${code}. Mã có hiệu lực trong 10 phút và chỉ dùng được một lần.\nNếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.`,
    }), reset.expiresAt]);
    return true;
  });
  if (queued) scheduleAccountEmailDelivery();
}

export async function resetPasswordWithCode(value: unknown, code: unknown, password: unknown, ipAddress?: string) {
  const email = normalizeEmail(value);
  if (typeof code !== 'string' || !(/^[0-9]{6}$/.test(code) || /^[A-Za-z0-9_-]{43}$/.test(code))) {
    throw invalid('Mã hoặc liên kết đặt lại mật khẩu không hợp lệ.');
  }
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw invalid('Mật khẩu mới phải có ít nhất 12 ký tự và tối đa 72 byte UTF-8.', 400, 'INVALID_PASSWORD');
  }

  const changed = await withActiveAccount(email, async (client, account) => {
    const { rows: [reset] } = await findValidResetDigest(client, [account.UserID, account.AuthVersion, email]);
    if (!reset) return false;
    if (!timingSafeEqual(reset.CodeDigest, digestCode(account.UserID, account.AuthVersion, code))) {
      await incrementResetAttempts(client, [account.UserID]);
      return false;
    }

    await saveNewPassword(client, [account.UserID, await bcrypt.hash(password, 12)]);
    await deleteUsedResetCode(client, [account.UserID]);
    await cancelResetEmails(client, account.UserID, true);
    await audit(client, account.UserID, 'Users', account.UserID, 'RESET_PASSWORD', null, null, undefined, ipAddress);
    return true;
  });
  if (!changed) {
    throw invalid('Mã xác nhận không hợp lệ, đã hết hạn hoặc đã vượt quá số lần thử.', 400, 'INVALID_RESET_CODE');
  }
}
