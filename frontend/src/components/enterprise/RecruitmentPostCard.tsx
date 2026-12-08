import { CalendarDays, Eye, LockKeyhole, Pencil, Send, Trash2 } from 'lucide-react';
import type { RecruitmentPost, RecruitmentWindow } from '@/services/enterpriseService';
import { canDeleteRecruitmentPost, formatRecruitmentDateTime, postEditLockReason, postPublishLockReason, recruitmentDisplayStatusLabels, recruitmentTotals, type RecruitmentDisplayStatus } from '@/utils/enterprise/recruitment';

interface Props {
  post: RecruitmentPost;
  view: 'table' | 'cards';
  displayStatus: RecruitmentDisplayStatus;
  window?: RecruitmentWindow;
  busy: boolean;
  now: number;
  onView: () => void;
  onEdit: () => void;
  onAction: (action: 'publish' | 'delete') => void;
}

const badgeColors: Record<RecruitmentDisplayStatus, string> = {
  DRAFT: 'bg-amber-100 text-amber-900',
  PUBLISHED: 'bg-blue-50 text-blue-900',
  RECRUITING: 'bg-emerald-100 text-emerald-900',
  CLOSED: 'bg-slate-100 text-slate-700',
  PENDING_REVIEW: 'bg-amber-50 text-amber-900',
  REJECTED: 'bg-rose-50 text-rose-800',
};
const actionClass = 'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-40';

export function RecruitmentPostCard({ post, view, displayStatus, window, busy, now, onView, onEdit, onAction }: Props) {
  const { capacity, remaining } = recruitmentTotals([post]);
  const positions = post.positions ?? [];
  const isEditableDraft = post.status === 'DRAFT' && !post.publishedAt;
  const editLockReason = postEditLockReason(post, window);
  const publishLockReason = isEditableDraft ? postPublishLockReason(post, window, now) : '';

  const canDelete = canDeleteRecruitmentPost(post);
  const isCard = view === 'cards';
  const hasDraftActions = isEditableDraft || canDelete;


  return <article data-post-id={post.id} aria-labelledby={`recruitment-post-${post.id}`}
    className={isCard
      ? 'grid min-w-0 grid-cols-2 grid-rows-[minmax(3.5rem,1fr)_auto_auto_auto] items-start gap-2 rounded-xl border border-[var(--enterprise-card-border)] bg-white p-3.5 shadow-sm hover:border-orange-200 focus-within:border-orange-200 sm:p-4'
      : 'grid min-w-0 grid-cols-2 items-center gap-x-3 gap-y-2 px-4 py-3 hover:bg-slate-50/70 focus-within:bg-slate-50/70 sm:px-5 lg:grid-cols-[var(--job-list-columns)] xl:gap-x-4'}>
    <div className={`col-span-2 min-w-0 ${isCard ? '' : 'lg:col-span-1'}`}>
      <h3 id={`recruitment-post-${post.id}`} className={`line-clamp-2 break-words font-bold leading-5 text-slate-900 ${isCard ? 'text-[15px]' : 'text-sm'}`} title={post.title}>{post.title}</h3>
      <p className="mt-1 truncate text-xs leading-5 text-slate-600" title={positions.map(position => position.title).join(', ')}>
        {positions[0]?.title || 'Chưa có vị trí'}
        {positions.length > 1 && <span className="ml-1.5 whitespace-nowrap tabular-nums text-slate-600">+{positions.length - 1} vị trí</span>}
      </p>
      {!isCard && post.periodCode && <p className="mt-0.5 truncate text-xs text-slate-600">{post.periodCode}</p>}
    </div>

    <p className={`min-w-0 ${isCard ? 'col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1' : ''}`}>
      <span className="sr-only">Trạng thái </span>
      <span className={`inline-flex max-w-full rounded-md px-2 py-1 text-xs font-semibold leading-4 ${badgeColors[displayStatus]}`}>
        {recruitmentDisplayStatusLabels[displayStatus]}
      </span>
      {isCard && post.periodCode && <span className="min-w-0 break-words text-xs text-slate-600">{post.periodCode}</span>}
    </p>

    <p className={`min-w-0 tabular-nums text-slate-600 ${isCard ? 'h-full rounded-lg bg-slate-50 px-2.5 py-2' : ''}`}>
      <span className={`block text-xs ${isCard ? '' : 'lg:sr-only'}`}>Còn trống / Chỉ tiêu</span>
      <strong className={isCard ? 'text-xl font-extrabold text-[var(--ojt-accent)]' : 'text-sm font-bold text-slate-900'}>{remaining}</strong>
      <span className="text-xs"> / {capacity}</span>
    </p>

    <p className={`min-w-0 text-xs tabular-nums text-slate-700 ${isCard ? 'h-full rounded-lg bg-slate-50 px-2.5 py-2' : ''}`}>
      <span className={`mb-0.5 flex items-center gap-1 text-slate-600 ${isCard ? '' : 'lg:sr-only'}`}>
        <CalendarDays size={13} aria-hidden="true" />Hạn ứng tuyển
      </span>
      <time dateTime={post.deadlineAt ?? undefined} className="block font-medium leading-5">{formatRecruitmentDateTime(post.deadlineAt)}</time>
    </p>

    <div role="group" aria-label="Thao tác tin tuyển dụng" className={isCard
      ? 'col-span-full mt-1 border-t border-slate-100 pt-1'
      : 'col-span-full border-t border-slate-100 pt-1 lg:col-span-1 lg:border-t-0 lg:pt-0'}>
      <div className={`flex flex-wrap items-center justify-end gap-0.5 ${isCard ? 'min-h-11' : ''}`}>
        <button type="button" data-view-post aria-label="Chi tiết tin tuyển dụng" title="Chi tiết tin tuyển dụng" onClick={onView}
          className={`${actionClass} text-slate-700 hover:bg-slate-100 ${hasDraftActions ? 'size-10 justify-center px-0' : ''}`}>
          <Eye size={16} aria-hidden="true" />{!hasDraftActions && 'Chi tiết'}
        </button>
        {isEditableDraft && <>
          <button type="button" data-edit-post aria-label="Chỉnh sửa tin nháp" title={editLockReason || 'Chỉnh sửa tin nháp'} disabled={busy || !!editLockReason}
            onClick={onEdit} className={`${actionClass} w-11 px-0 text-slate-700 hover:bg-slate-100`}>
            <Pencil size={16} aria-hidden="true" />
          </button>
          <button type="button" data-publish-post aria-label="Công bố tin tuyển dụng" title="Công bố tin tuyển dụng" disabled={busy} aria-describedby={publishLockReason ? `recruitment-post-lock-${post.id}` : undefined}
            onClick={() => onAction('publish')} className={`${actionClass} w-11 px-0 ${publishLockReason ? 'bg-slate-100 text-slate-700 hover:bg-slate-200' : 'bg-orange-50 text-orange-900 hover:bg-orange-100'}`}>
            <Send size={16} aria-hidden="true" />
          </button>
        </>}
        {canDelete && <button type="button" data-delete-post aria-label="Xóa nháp" title="Xóa vĩnh viễn tin nháp" disabled={busy}
          onClick={() => onAction('delete')} className={`${actionClass} size-10 justify-center px-0 text-rose-700 hover:bg-rose-50`}><Trash2 size={15} aria-hidden="true" /></button>}
      </div>
      {publishLockReason && <p id={`recruitment-post-lock-${post.id}`} className="mt-1 flex items-start gap-1.5 text-xs leading-5 text-amber-900">
        <LockKeyhole size={14} aria-hidden="true" className="mt-0.5 shrink-0" />{publishLockReason}
      </p>}
    </div>
  </article>;
}
