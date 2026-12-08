import {RecruitmentRequirements} from '@/components/common/RecruitmentRequirements';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, LockKeyhole, MapPin, Pencil, Users, X } from 'lucide-react';
import type { RecruitmentPost } from '@/services/enterpriseService';
import { formatRecruitmentDate, recruitmentDisplayStatusLabels, recruitmentTotals, type RecruitmentDisplayStatus } from '@/utils/enterprise/recruitment';

const workModes: Record<string, string> = { ONSITE: 'Tại văn phòng', REMOTE: 'Từ xa', HYBRID: 'Kết hợp' };

interface Props {
  post: RecruitmentPost;
  displayStatus: RecruitmentDisplayStatus;
  lockReason: string;
  onClose: () => void;
  onEdit: () => void;
}

// Hộp xem nội dung tin, danh sách vị trí và lý do khóa chỉnh sửa nếu có.
export function RecruitmentPostDetailsDialog({ post, displayStatus, lockReason, onClose, onEdit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const totals = recruitmentTotals([post]);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return createPortal(<dialog ref={dialog} aria-labelledby="recruitment-details-title"
    className="enterprise-dialog max-w-3xl"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="enterprise-dialog__frame">
      <header className="enterprise-dialog__header">
        <div className="min-w-0">
          <h2 id="recruitment-details-title" className="break-words text-xl font-bold text-slate-900">{post.title}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span className={`rounded-md px-2 py-1 font-semibold ${displayStatus === 'RECRUITING' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-800'}`}>{recruitmentDisplayStatusLabels[displayStatus]}</span>
            {post.periodCode && <span>{post.periodCode}</span>}
          </p>
        </div>
        <button type="button" aria-label="Đóng chi tiết" onClick={onClose} className="enterprise-dialog__button enterprise-dialog__close"><X size={20} /></button>
      </header>
      <div className="enterprise-dialog__body space-y-6">
        <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
          <p className="flex items-start gap-2 tabular-nums text-slate-600"><Users size={16} className="mt-0.5 shrink-0 text-orange-700" /><span>Còn <strong>{totals.remaining}/{totals.capacity}</strong> chỗ<br />{totals.positions} vị trí</span></p>
          <p className="flex items-start gap-2 tabular-nums text-slate-600"><CalendarDays size={16} className="mt-0.5 shrink-0 text-orange-700" /><span>Hạn ứng tuyển<br /><strong className="font-medium">{formatRecruitmentDate(post.deadlineAt)}</strong></span></p>
        </div>
        <section><h3 className="mb-2 font-semibold text-slate-900">Nội dung tuyển dụng</h3><p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{post.content}</p></section>
        {post.benefits && <section><h3 className="mb-2 font-semibold text-slate-900">Quyền lợi</h3><p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{post.benefits}</p></section>}
        {post.applicationInstructions && <section><h3 className="mb-2 font-semibold text-slate-900">Hướng dẫn ứng tuyển</h3><p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{post.applicationInstructions}</p></section>}
        <section>
          <h3 className="font-semibold text-slate-900">Vị trí tuyển dụng</h3>
          <div className="mt-3 divide-y divide-slate-100">{(post.positions ?? []).map(position => <div key={position.id} className="space-y-3 py-4 first:pt-0">
            <div className="flex flex-wrap items-start justify-between gap-2"><h4 className="min-w-0 break-words font-semibold text-slate-800">{position.title}</h4><span className="rounded-md bg-orange-50 px-2.5 py-1 text-xs font-medium tabular-nums text-orange-800">Còn {position.remainingSlots}/{position.capacity} chỗ</span></div>
            {(position.location || position.workMode) && <p className="flex items-start gap-1.5 text-xs text-slate-500"><MapPin size={14} className="shrink-0" />{[position.location, position.workMode ? workModes[position.workMode] ?? position.workMode : null].filter(Boolean).join(', ')}</p>}
            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-600"><strong className="font-medium text-slate-800">Mô tả công việc: </strong>{position.description}</p>
            <RecruitmentRequirements value={position}/>
          </div>)}</div>
        </section>
        {post.reviewReason && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Ghi chú trước đây: {post.reviewReason}</p>}
      </div>
      <footer className="enterprise-dialog__footer space-y-3">
        {lockReason && <p className="flex items-start gap-2 text-xs text-amber-800"><LockKeyhole size={14} className="shrink-0" />{lockReason}</p>}
        <div className="enterprise-dialog__actions">
          <button type="button" onClick={onClose} className="enterprise-dialog__button">Đóng</button>
          <button type="button" disabled={!!lockReason} title={lockReason || 'Chỉnh sửa tin tuyển dụng'} onClick={onEdit} className="enterprise-dialog__button enterprise-dialog__button--primary"><Pencil size={16} />Chỉnh sửa tin</button>
        </div>
      </footer>
    </div>
  </dialog>, document.body);
}
