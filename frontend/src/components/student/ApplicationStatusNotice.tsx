import { CheckCircle2, Clock3, FileText, XCircle } from 'lucide-react';
import { applicationRejectionReason, studentApplicationState, type ApplicationStatusSource } from '@/utils/student/applicationStatus';
import { statusText } from './PortalUI';

export function ApplicationRejectionDetails({ application, showReapplyGuidance }: {
  application: ApplicationStatusSource;
  showReapplyGuidance: boolean;
}) {
  return <>
    <p className="whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">
      <strong>Lý do từ chối từ doanh nghiệp:</strong> {applicationRejectionReason(application)}
    </p>
    {showReapplyGuidance && (
      <p className="text-sm leading-6">Bạn có thể đăng ký doanh nghiệp khác hoặc vị trí khác còn nhận hồ sơ nếu đáp ứng điều kiện. Không nộp lại đúng vị trí đã ứng tuyển trong cùng tin tuyển dụng.</p>
    )}
  </>;
}

export function ApplicationStatusNotice({ application, onView, onReapply, canReapply = false, showReapplyGuidance = true }: {
  application: ApplicationStatusSource & { company: { name: string }; position: { title: string } };
  onView?: () => void;
  onReapply?: () => void;
  canReapply?: boolean;
  showReapplyGuidance?: boolean;
}) {
  const state = studentApplicationState(application);
  const company = application.company.name || 'doanh nghiệp';
  const Icon = state === 'accepted' ? CheckCircle2 : state === 'rejected' ? XCircle : state === 'pending' ? Clock3 : FileText;
  const tone = state === 'accepted' ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
    : state === 'rejected' ? 'border-rose-200 bg-rose-50 text-rose-900'
    : state === 'pending' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-700';
  const title = state === 'pending' ? 'Đang đợi duyệt'
    : state === 'accepted' ? `Đã được ${company} tiếp nhận`
    : state === 'rejected' ? `Hồ sơ bị ${company} từ chối` : statusText(application.status);
  return <section aria-label="Trạng thái hồ sơ ứng tuyển" className={`min-w-0 rounded-xl border p-4 ${tone}`}>
    <div className="flex items-start gap-3">
      <Icon size={21} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="break-words font-semibold">{title}</p>
        <p className="break-words text-sm">{company} · {application.position.title}</p>
        {state === 'pending' && <p className="text-sm leading-6">Hồ sơ đã được gửi đến doanh nghiệp và đang đợi xét duyệt. Bạn chưa thể đăng ký thêm doanh nghiệp hoặc vị trí khác trong kỳ này cho đến khi có kết quả từ chối.</p>}
        {state === 'accepted' && <p className="text-sm leading-6">Bạn đã có doanh nghiệp tiếp nhận thực tập. Bạn không thể nộp thêm hồ sơ trong kỳ OJT này.</p>}
        {state === 'rejected' && <ApplicationRejectionDetails application={application} showReapplyGuidance={showReapplyGuidance} />}
        {state === 'rejected' && onReapply ? <button type="button" disabled={!canReapply} onClick={onReapply}
          className="mt-1 rounded-lg border border-current bg-white px-3 py-2 text-sm font-semibold hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-50">Đăng ký doanh nghiệp khác</button>
          : onView && <button type="button" onClick={onView} className="mt-1 rounded text-sm font-semibold underline underline-offset-4">Xem hồ sơ đã nộp</button>}
      </div>
    </div>
  </section>;
}
