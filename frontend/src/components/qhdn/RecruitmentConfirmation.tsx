import { useEffect, useRef } from 'react';
import { ArrowRight, CalendarDays, CalendarPlus, GraduationCap, Loader2, Play } from 'lucide-react';
import { workflowPrimary, workflowSecondary } from './StudentWorkflowUi';
import { recruitmentPhases, type PhaseSchedule } from '@/utils/shared/recruitmentSchedule';

export function RecruitmentSemesterNotice({ semesterName }: { semesterName?: string }) {
  return <div className="space-y-4">
    <div className="rounded-2xl border border-orange-100 bg-orange-50/60 p-4 sm:p-5">
      <p className="text-sm leading-7 text-slate-700">
        Sinh viên đủ điều kiện OJT trong <strong className="font-semibold text-slate-900">{semesterName ? `học kỳ ${semesterName}` : 'học kỳ hiện tại'}</strong> được đăng ký doanh nghiệp trong đợt này và sẽ bắt đầu thực tập vào <strong className="font-semibold text-orange-700">học kỳ kế tiếp</strong>.
      </p>
    </div>
    <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
      <div className="rounded-xl border border-slate-200 p-4">
        <p className="flex items-center gap-2 text-xs font-medium text-slate-500"><CalendarDays size={16} className="text-orange-600" />Học kỳ xét điều kiện và đăng ký doanh nghiệp</p>
        <p className="mt-2 text-sm font-semibold text-slate-900">{semesterName || 'Học kỳ hiện tại'}</p>
      </div>
      <ArrowRight size={18} className="hidden text-slate-400 sm:block" aria-hidden="true" />
      <div className="rounded-xl border border-[var(--enterprise-warm-line)] bg-[var(--enterprise-warm)] p-4">
        <p className="flex items-center gap-2 text-xs font-medium text-slate-500"><GraduationCap size={17} className="text-[var(--enterprise-action)]" />Học kỳ bắt đầu thực tập OJT</p>
        <p className="mt-2 text-sm font-semibold text-[var(--ojt-menu-accent-ink)]">Học kỳ kế tiếp</p>
      </div>
    </div>
  </div>;
}

export function RecruitmentConfirmationContent({ action, semesterName, roundName, schedule, busy, disabled, onBack, onConfirm }: {
  action: 'create' | 'save' | 'open';
  semesterName?: string;
  roundName: string;
  schedule?: Partial<PhaseSchedule>;
  busy: boolean;
  disabled?: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const backButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { backButton.current?.focus({ preventScroll: true }); }, []);
  const label = action === 'open' ? 'Xác nhận mở đợt' : action === 'save' ? 'Xác nhận lưu lịch' : 'Xác nhận tạo đợt';
  const busyLabel = action === 'open' ? 'Đang mở đợt…' : action === 'save' ? 'Đang lưu lịch…' : 'Đang tạo đợt…';
  const isOpening = action === 'open';
  const Icon = isOpening ? Play : CalendarPlus;

  // Tạo đợt chỉ lưu lịch ở trạng thái chưa mở; mở đợt mới kích hoạt các giai đoạn theo lịch.
  return <div className="space-y-5" aria-busy={busy}>
    {action === 'save' ? <p className="break-words text-base font-semibold text-slate-900">{roundName}</p> :
      <div className={'flex items-start gap-3 rounded-2xl border p-4 sm:gap-4 sm:p-5 ' + (isOpening ? 'border-emerald-200 bg-emerald-50/70' : 'border-[var(--enterprise-warm-line)] bg-[var(--enterprise-warm)]')}>
        <span className={'grid size-11 shrink-0 place-items-center rounded-xl bg-white ' + (isOpening ? 'text-emerald-600 ring-1 ring-emerald-100' : 'text-[var(--enterprise-action)] ring-1 ring-[var(--enterprise-warm-line)]')}><Icon size={22} aria-hidden="true" /></span>
        <div className="min-w-0 space-y-2">
          <p className={'text-xs font-bold uppercase tracking-wide ' + (isOpening ? 'text-emerald-700' : 'text-[var(--ojt-menu-accent-ink)]')}>{isOpening ? 'Kích hoạt đợt tuyển dụng' : 'Tạo mới đợt tuyển dụng'}</p>
          <p className="break-words text-base font-bold leading-relaxed text-slate-900">{roundName}</p>
          <p className="text-sm leading-6 text-slate-600">{isOpening
            ? 'Mở đợt đã tạo để doanh nghiệp và sinh viên tham gia theo các mốc thời gian đã thiết lập.'
            : 'Kiểm tra lịch trước khi tạo. Đợt mới được lưu ở trạng thái Chưa mở.'}</p>
        </div>
      </div>}
    {action === 'create' ? <>
      <section aria-label="Lịch tuyển dụng đã thiết lập" className="overflow-hidden rounded-2xl border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-800">Lịch tuyển dụng đã thiết lập</h3>
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-500">Chưa mở</span>
        </div>
        <dl className="divide-y divide-slate-100 px-4">{recruitmentPhases.map(phase => <div key={phase.key} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4">
          <dt className="text-sm font-medium text-slate-700">{phase.label}</dt>
          <dd className="space-y-1 text-xs leading-5 tabular-nums text-slate-500">
            <p><span className="inline-block w-14 text-slate-400">Bắt đầu</span>{schedule?.[`${phase.key}StartsAt`] || '—'}</p>
            <p><span className="inline-block w-14 text-slate-400">Kết thúc</span>{schedule?.[`${phase.key}EndsAt`] || '—'}</p>
          </dd>
        </div>)}</dl>
      </section>
      <div className="space-y-2 text-sm leading-6 text-slate-600">
        <p>Sinh viên đăng ký trong <strong className="font-semibold text-slate-800">{semesterName || 'học kỳ hiện tại'}</strong> và bắt đầu thực tập vào <strong className="font-semibold text-slate-800">học kỳ kế tiếp</strong>.</p>
        <p>Sau khi tạo thành công, chọn <strong className="font-semibold text-orange-700">Mở đợt</strong> để kích hoạt đợt tuyển dụng.</p>
      </div>
    </> : <>
      <RecruitmentSemesterNotice semesterName={semesterName} />
      <p className="text-sm leading-relaxed text-slate-500">{isOpening ? 'Các giai đoạn chỉ bắt đầu khi đến thời gian đã thiết lập trong lịch tuyển dụng.' : 'Vui lòng kiểm tra thông tin học kỳ trước khi xác nhận.'}</p>
    </>}
    <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
      <button ref={backButton} type="button" className={workflowSecondary} disabled={busy} onClick={onBack}>{action === 'open' ? 'Hủy' : 'Quay lại chỉnh sửa'}</button>
      <button type="button" className={workflowPrimary} disabled={busy || disabled} onClick={onConfirm}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : action !== 'save' && <Icon size={16} aria-hidden="true" />}{busy ? busyLabel : label}</button>
    </div>
  </div>;
}
