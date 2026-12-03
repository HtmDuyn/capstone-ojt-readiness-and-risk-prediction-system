import { pool } from '../config/database';
import { deliverEmails } from '../modules/email-outbox/email-delivery.service';
import { queueDueDeadlineNotices } from '../modules/recruitment/notifications/notification.service';
import { registerEmailWakeup } from '../shared/email-wakeup';
export { deliverEmails } from '../modules/email-outbox/email-delivery.service';
export { scheduleAccountEmailDelivery } from '../shared/email-wakeup';

export function startProvisioningJobs() {
  let busy = false, stopped = false;
  let requested = false;
  const tick = async () => {
    if (busy || stopped) return;
    busy = true;
    try {
      for(const [name,job] of [['deadline',queueDueDeadlineNotices],['email',deliverEmails]] as const) {
        try {
          const delivered = await job();
          if (name === 'email' && delivered >= 20) requested = true;
        }
        catch (error: any) {
          // Log codes only: SMTP messages may contain recipient data or credentials.
          const category = /timeout exceeded when trying to connect|connection timeout/i.test(String(error?.message ?? ''))
            ? 'DB_CONNECTION_TIMEOUT'
            : String(error?.message ?? '').startsWith('EMAIL_OUTBOX_KEY must be') ? 'EMAIL_KEY_INVALID' : 'UNKNOWN';
          const code = String(error?.code ?? error?.errorCode ?? category).replace(/[^A-Za-z0-9_]/g, '').slice(0, 80);
          console.error(`Provisioning ${name} job failed. Code: ${code}.`,
            code === 'DB_CONNECTION_TIMEOUT' ? `Timed out acquiring a database connection. Pool total=${pool?.totalCount}, idle=${pool?.idleCount}, waiting=${pool?.waitingCount}.` :
            code === 'EMAIL_KEY_INVALID' ? 'EMAIL_OUTBOX_KEY must contain exactly 64 hexadecimal characters.' :
            ['ENOTFOUND','EAI_AGAIN'].includes(code) ? 'Cannot resolve the database hostname. Check DB_HOST or the connection URL and network DNS. The job will retry on its next scheduled run.' :
            code === '57014' ? 'Database statement timed out.' :
            code === 'XX000' ? 'Database/pooler error; check connection capacity.' :
            name === 'email' ? 'Check database and mail configuration.' : 'Check database connection, locks and schema.');
        }
      }
    }
    finally {
      busy = false;
      if (requested && !stopped) {
        requested = false;
        void tick();
      }
    }
  };
  const wake = () => {
    if (busy) requested = true;
    else void tick();
  };
  const unregister = registerEmailWakeup(wake);
  const timer = setInterval(() => void tick(), 60000);
  timer.unref();
  void tick();
  return () => {
    stopped = true;
    clearInterval(timer);
    unregister();
  };
}
