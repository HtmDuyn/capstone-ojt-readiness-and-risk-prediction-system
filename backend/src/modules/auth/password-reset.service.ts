import { createHmac,randomBytes } from 'node:crypto';
import { authConfig } from '../../config/auth';
import { frontendLoginUrl } from '../../config/frontend';
import { mailIsConfigured } from '../../config/mail';
import { wakeEmailAfterCommit } from '../../shared/email-wakeup';
import { inputError as invalid } from '../../shared/errors';
import { academicTransaction } from '../academic/academic-transaction.service';
import { encryptEmail } from '../imports/email-delivery/email.crypto';
import { audit } from '../system/audit.repository';
import { cancelPriorResetEmail,findRecentResetRequest,lockResetAccount,queueAdminResetEmail,saveAdminResetCode } from './auth.repository';

export async function requestPasswordReset(userId: number, actor: number) {
  if (!mailIsConfigured() || !/^[a-f0-9]{64}$/i.test(process.env.EMAIL_OUTBOX_KEY ?? ''))
    throw invalid('Dịch vụ gửi email đặt lại mật khẩu chưa khả dụng.', 503, 'RESET_NOT_CONFIGURED');
  const loginUrl = frontendLoginUrl();
  return academicTransaction(async client => {
    const account = (await lockResetAccount(client, [userId])).rows[0];
    if (!account) throw invalid('Không tìm thấy tài khoản.', 404);
    if (account.Status !== 'ACTIVE') throw invalid('Chỉ có thể đặt lại mật khẩu cho tài khoản đang hoạt động.', 409);
    const previous = (await findRecentResetRequest(client, [userId])).rows[0];
    if (previous?.recent) throw invalid('Vui lòng đợi 60 giây trước khi gửi lại email.', 429, 'RESET_RATE_LIMITED');
    const token = randomBytes(32).toString('base64url');
    const digest = createHmac('sha256', authConfig.jwtSecret)
      .update(`password-reset:${userId}:${account.AuthVersion}:${token}`).digest();
    const link = new URL(loginUrl);
    link.searchParams.set('resetEmail', account.Email);
    link.searchParams.set('resetToken', token);
    const payload = encryptEmail({
      subject: 'Đặt lại mật khẩu hệ thống OJT',
      text: `Xin chào ${account.FullName},\nMở liên kết sau để đặt mật khẩu mới: ${link.toString()}\nLiên kết có hiệu lực trong 10 phút và chỉ dùng được một lần.\nNếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.`,
    });
    const reset = (await saveAdminResetCode(client, [userId, digest, account.Email, account.AuthVersion])).rows[0];
    await cancelPriorResetEmail(client, [userId]);
    const email = (await queueAdminResetEmail(client, [userId, account.Email, payload, reset.ExpiresAt])).rows[0];
    await audit(client, actor, 'Users', userId, 'REQUEST_PASSWORD_RESET', null, { emailId: email.EmailID, expiresAt: reset.ExpiresAt });
    return { userId, emailId: email.EmailID, status: 'QUEUED', expiresAt: reset.ExpiresAt };
  }).then(wakeEmailAfterCommit);
}
