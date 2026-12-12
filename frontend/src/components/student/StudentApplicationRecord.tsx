import { ArrowUpRight, Building2, CalendarDays, CheckCircle2, Clock3, FileText, XCircle } from 'lucide-react';
import type { StudentCertificate } from '@/services/studentService';
import type { CV } from '@/types/student/portal';
import { studentApplicationState, type ApplicationStatusSource } from '@/utils/student/applicationStatus';
import { ApplicationRejectionDetails } from './ApplicationStatusNotice';
import { dateText, statusText } from './PortalUI';

export type StudentApplication = ApplicationStatusSource & {
  id: number;
  appliedAt: string;
  company: { name: string };
  position: { title: string };
  cv?: CV | null;
  certificates?: StudentCertificate[];
};

const recordStatuses = {
  accepted: { label: 'Đã tiếp nhận', icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-900' },
  pending: { label: 'Đang đợi duyệt', icon: Clock3, tone: 'bg-amber-50 text-amber-900' },
  rejected: { label: 'Bị từ chối', icon: XCircle, tone: 'bg-rose-50 text-rose-900' },
  withdrawn: { label: 'Đã rút hồ sơ', icon: FileText, tone: 'bg-slate-100 text-slate-700' },
};

export function StudentApplicationRecord({ application, onReapply, canReapply }: {
  application: StudentApplication;
  onReapply?: () => void;
  canReapply: boolean;
}) {
  const state = studentApplicationState(application);
  const { label, icon: StatusIcon, tone } = state === 'unknown'
    ? { label: statusText(application.status), icon: FileText, tone: 'bg-slate-100 text-slate-700' }
    : recordStatuses[state];
  const certificates = application.certificates ?? [];
  const cv = application.cv;

  return (
    <article className="student-panel min-w-0 px-4 py-3.5 sm:px-5 sm:py-4">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2.5">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="text-base font-semibold leading-snug [overflow-wrap:anywhere]">{application.position.title}</h3>
          <ul className="student-muted mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <li className="flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
              <Building2 size={15} className="shrink-0" aria-hidden="true" />
              <span className="min-w-0">{application.company.name}</span>
            </li>
            <li className="flex items-center gap-1.5">
              <CalendarDays size={15} className="shrink-0" aria-hidden="true" />
              <span>Nộp lúc <time dateTime={application.appliedAt}>{dateText(application.appliedAt)}</time></span>
            </li>
          </ul>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>
          <StatusIcon size={14} className="shrink-0" aria-hidden="true" />
          {label}
        </span>
      </header>

      {state === 'rejected' && (
        <div className="mt-3 space-y-2 rounded-lg bg-rose-50 px-3 py-2.5 text-rose-900">
          <ApplicationRejectionDetails application={application} showReapplyGuidance={!!onReapply} />
          {onReapply && (
            <button
              type="button"
              onClick={onReapply}
              disabled={!canReapply}
              className="student-secondary bg-white px-3 text-sm disabled:cursor-not-allowed disabled:opacity-55"
            >
              Đăng ký doanh nghiệp khác
            </button>
          )}
        </div>
      )}

      {(cv || certificates.length > 0) && (
        <dl className="student-section-divider student-muted mt-3 grid gap-x-6 gap-y-3 pt-3 text-sm sm:grid-cols-2">
          {cv && (
            <div className="min-w-0">
              <dt className="mb-1 font-medium text-[var(--student-ink)]">CV đã gửi</dt>
              <dd className="flex items-start gap-1.5 [overflow-wrap:anywhere]">
                <FileText size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0">{cv.fileName}</span>
              </dd>
            </div>
          )}
          {certificates.length > 0 && (
            <div className="min-w-0">
              <dt className="mb-1 font-medium text-[var(--student-ink)]">Chứng chỉ đính kèm</dt>
              <dd>
                <ul className="space-y-1">
                  {certificates.map((item, index) => (
                    <li key={index}>
                      <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-start gap-1.5 rounded text-[var(--student-focus)] underline underline-offset-2 [overflow-wrap:anywhere]">
                        <ArrowUpRight size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0">{item.name}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>
      )}
    </article>
  );
}
