import type { FormEventHandler } from 'react';
import { createPortal } from 'react-dom';
import { Briefcase, CheckSquare, Loader2, Users } from 'lucide-react';
import type { EnterpriseIntern, InternTaskDraft } from '@/types/enterprise/enterpriseTypes';
import { vietnamTaskMinute } from '@/utils/shared/taskTime';

const quickDeadlines = [
  { days: 3, label: '+3 ngày' },
  { days: 7, label: '+1 tuần' },
  { days: 14, label: '+2 tuần' },
];
const labelClass = 'mb-1 block text-xs font-semibold text-slate-700';
const inputClass = 'w-full rounded-xl border border-slate-200 px-3.5 outline-none transition focus:ring-2 focus:ring-orange-500';

interface InternTaskAssignmentDialogProps {
  draft: InternTaskDraft;
  recipients: readonly EnterpriseIntern[];
  recipientCount: number;
  deadlineRange: { maxDate: string; valid: boolean };
  deadlineInvalid: boolean;
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onFieldChange: (field: keyof InternTaskDraft, value: string) => void;
  onQuickDeadline: (days: number) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
}

function TaskRecipients({ recipients, recipientCount }: Pick<InternTaskAssignmentDialogProps, 'recipients' | 'recipientCount'>) {
  return (
    <section className="space-y-3 border-t border-slate-100 pt-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Users className="h-4 w-4 text-orange-600" />
          2. Danh sách sinh viên nhận nhiệm vụ
        </h4>
        <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
          {recipientCount} sinh viên đã chọn
        </span>
      </header>
      <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-slate-100 text-slate-600">
            <tr>
              <th className="px-3 py-2.5 font-semibold">STT</th>
              <th className="px-3 py-2.5 font-semibold">Sinh viên</th>
              <th className="px-3 py-2.5 font-semibold">Mã sinh viên</th>
              <th className="px-3 py-2.5 font-semibold">Vị trí</th>
              <th className="px-3 py-2.5 text-center font-semibold">Nhiệm vụ hoàn thành</th>
              <th className="px-3 py-2.5 text-center font-semibold">Tiến độ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {recipients.map((intern, index) => (
              <tr key={intern.id} className="hover:bg-orange-50/40">
                <td className="px-3 py-2.5 text-slate-500">{index + 1}</td>
                <td className="px-3 py-2.5 font-semibold text-slate-900">{intern.fullName}</td>
                <td className="px-3 py-2.5 text-slate-600">{intern.studentCode}</td>
                <td className="px-3 py-2.5 text-slate-600">{intern.position}</td>
                <td className="px-3 py-2.5 text-center text-slate-700 tabular-nums">
                  {intern.completedTasks}/{intern.totalTasks}
                </td>
                <td className="px-3 py-2.5 text-center font-semibold text-slate-700 tabular-nums">
                  {intern.progressPercent}%
                </td>
              </tr>
            ))}
            {recipients.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Chưa chọn sinh viên ở màn hình chính.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// Màn xác nhận cho phép kiểm tra nội dung, thời hạn chung và danh sách người nhận.
export function InternTaskAssignmentDialog({
  draft, recipients, recipientCount, deadlineRange, deadlineInvalid,
  isSubmitting, error, onClose, onFieldChange, onQuickDeadline, onSubmit,
}: InternTaskAssignmentDialogProps) {
  const canSubmit = !isSubmitting && recipientCount > 0 && !!draft.title.trim() && !!draft.deadline && !deadlineInvalid;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-sm animate-fadeIn">
      <div role="dialog" aria-modal="true" aria-labelledby="bulk-task-modal-title" className="my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-orange-50/70 via-white to-amber-50/50 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white shadow-xs">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <h3 id="bulk-task-modal-title" className="text-base font-extrabold text-slate-900">
                Giao nhiệm vụ thực tập OJT
              </h3>
              <p className="text-xs text-slate-500">
                Kiểm tra danh sách sinh viên nhận nhiệm vụ bên dưới trước khi xác nhận.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp giao nhiệm vụ"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5 sm:p-7">
            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}
            <div className="space-y-4">
              <h4 className="flex items-center gap-2 border-b border-slate-100 pb-1 text-xs font-bold uppercase tracking-wider text-slate-900">
                <Briefcase className="h-4 w-4 text-orange-600" />
                1. Nội dung nhiệm vụ và hạn nộp
              </h4>
              <div>
                <label htmlFor="enterprise-task-title" className={labelClass}>
                  Tiêu đề nhiệm vụ <span className="text-rose-500">*</span>
                </label>
                <input
                  id="enterprise-task-title"
                  type="text"
                  required
                  placeholder="Tên nhiệm vụ cần hoàn thành"
                  className={`${inputClass} py-3 text-sm placeholder:text-slate-400`}
                  value={draft.title}
                  onChange={event => onFieldChange('title', event.target.value)}
                />
              </div>
              <div>
                <label htmlFor="enterprise-task-description" className={labelClass}>Mô tả chi tiết</label>
                <textarea
                  id="enterprise-task-description"
                  rows={3}
                  placeholder="Mô tả yêu cầu và kết quả cần bàn giao"
                  className={`${inputClass} py-2.5 text-xs font-medium placeholder:text-slate-400`}
                  value={draft.description}
                  onChange={event => onFieldChange('description', event.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="enterprise-task-deadline" className={labelClass}>
                    Hạn nộp (giờ Việt Nam) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="enterprise-task-deadline"
                    type="datetime-local"
                    required
                    aria-describedby={recipientCount ? 'enterprise-task-deadline-note' : undefined}
                    min={vietnamTaskMinute(new Date(Date.now() + 60_000))}
                    max={deadlineRange.valid ? deadlineRange.maxDate + 'T23:59' : undefined}
                    className={`${inputClass} py-3 text-sm`}
                    value={draft.deadline}
                    onChange={event => onFieldChange('deadline', event.target.value)}
                  />
                  <div className="mt-2 flex items-center gap-1.5">
                    <span className="text-[10px] text-slate-400">Chọn nhanh:</span>
                    {quickDeadlines.map(({ days, label }) => (
                      <button
                        key={days}
                        type="button"
                        disabled={!deadlineRange.valid}
                        onClick={() => onQuickDeadline(days)}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 transition-colors hover:bg-orange-100 hover:text-orange-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {recipientCount > 0 && (
                    <p id="enterprise-task-deadline-note" className={`mt-2 text-xs ${deadlineRange.valid ? 'text-slate-600' : 'text-rose-600'}`}>
                      {deadlineRange.valid
                        ? `Hạn nộp chung muộn nhất là 23:59 ngày ${deadlineRange.maxDate.split('-').reverse().join('/')}, theo ngày kết thúc sớm nhất trong nhóm.`
                        : 'Không có hạn nộp còn hiệu lực cho cả nhóm. Kiểm tra ngày kết thúc thực tập của các sinh viên đã chọn.'}
                    </p>
                  )}
                  {deadlineRange.valid && draft.deadline && deadlineInvalid && (
                    <p className="mt-1 text-[10px] text-rose-600">
                      Chọn giờ nộp sau thời điểm hiện tại và không vượt ngày kết thúc thực tập.
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="enterprise-task-mentor" className={labelClass}>Mentor</label>
                  <input
                    id="enterprise-task-mentor"
                    type="text"
                    maxLength={150}
                    value={draft.assignedBy}
                    onChange={event => onFieldChange('assignedBy', event.target.value)}
                    placeholder="Nhập họ tên mentor hoặc leader giao nhiệm vụ"
                    className={`${inputClass} py-2.5 text-xs font-medium placeholder:text-slate-400`}
                  />
                </div>
              </div>
            </div>
            <TaskRecipients recipients={recipients} recipientCount={recipientCount} />
          </div>
          <div className="flex shrink-0 flex-col justify-between gap-3 border-t border-slate-100 bg-white px-5 py-4 sm:flex-row sm:items-center sm:px-7">
            <p className="text-xs font-medium text-slate-600">
              {recipientCount ? (
                <>Sẽ giao nhiệm vụ tới <strong className="font-bold text-orange-600">{recipientCount} sinh viên</strong> được chọn.</>
              ) : (
                <span className="text-slate-400">Chưa chọn sinh viên nào</span>
              )}
            </p>
            <div className="flex items-center gap-2.5">
              <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50">
                Hủy bỏ
              </button>
              <button type="submit" disabled={!canSubmit} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckSquare className="h-4 w-4" />}
                <span>{isSubmitting ? 'Đang giao nhiệm vụ...' : `Xác nhận giao nhiệm vụ (${recipientCount} SV)`}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
