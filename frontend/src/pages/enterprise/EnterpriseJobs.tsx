import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, BriefcaseBusiness, CalendarDays, ChevronLeft, ChevronRight, Grid2X2, List, Loader2, LockKeyhole, Plus, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { RecruitmentPostDialog } from '@/components/enterprise/RecruitmentPostDialog';
import { RecruitmentPostDetailsDialog } from '@/components/enterprise/RecruitmentPostDetailsDialog';
import { useEnterpriseRecruitmentFeedback } from '@/components/enterprise/EnterpriseRecruitmentNoticeDialog';
import { notifyEnterprise } from '@/utils/enterprise/enterpriseToast';
import { RecruitmentPostCard } from '@/components/enterprise/RecruitmentPostCard';
import { enterprisePeriodLabels, formatRecruitmentDateTime, loadRecruitmentData, postDeleteLockReason, postEditLockReason, postPublishLockReason, recruitmentDisplayStatus, recruitmentDisplayStatusLabels, recruitmentError, recruitmentStatusLabels, recruitmentTotals, windowAcceptsPosts, windowAllowsPostCreation } from '@/utils/enterprise/recruitment';
import { enterpriseService, type RecruitmentPost, type RecruitmentWindow } from '@/services/enterpriseService';
import { useEnterprise } from '@/contexts/EnterpriseContext';
import { useEnterpriseCacheRefresh } from '@/hooks/enterprise/useEnterpriseCacheRefresh';

const PAGE_SIZE = 10;
const currentStatuses = ['DRAFT', 'PUBLISHED', 'RECRUITING', 'CLOSED'] as const;
const recruitmentCachePrefixes = ['/enterprise/recruitment/posts:', '/enterprise/recruitment/windows:'];
const controlClass = 'min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600';
const actionFocus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 active:bg-orange-100';

const postActivityTime = (post: RecruitmentPost) => Date.parse(post.publishedAt ?? post.createdAt ?? '') || 0;

// Trang Tuyển dụng gồm lịch đăng tin, bộ lọc, danh sách tin và các thao tác với tin nháp.
export function EnterpriseJobs() {
  // Lưu bộ lọc trạng thái vào URL để mở đúng danh sách khi đi từ trang Tổng quan.
  const [params, setParams] = useSearchParams();
  const status = currentStatuses.find(value => value === params.get('status')) ?? '';
  const selectStatus = (next: string) => {
    if (next === status) return;
    setParams(next ? { status: next } : {}, { preventScrollReset: true });
  };

  const { reload: reloadProfile } = useEnterprise();
  const [posts, setPosts] = useState<RecruitmentPost[]>([]);
  const [windows, setWindows] = useState<RecruitmentWindow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const feedback = useEnterpriseRecruitmentFeedback();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEnterpriseCacheRefresh(recruitmentCachePrefixes, refresh);
  const [now, setNow] = useState(Date.now);
  const [selectedWindowId, setSelectedWindowId] = useState<number>(-1);
  const [periodStatusFilter, setPeriodStatusFilter] = useState<'' | RecruitmentWindow['periodStatus']>('');
  const [search, setSearch] = useState('');
  const [listView, setListView] = useState<'table' | 'cards'>('cards');
  const [page, setPage] = useState(1);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const [editor, setEditor] = useState<{ post: RecruitmentPost | null } | null>(null);
  const [detailPost, setDetailPost] = useState<RecruitmentPost | null>(null);
  const [actionBusy, setActionBusy] = useState<number | null>(null);

  // Tải tin và đợt đăng tin. Khi mở lần đầu, ưu tiên đợt còn nhận tin.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    void loadRecruitmentData(controller.signal).then(({ posts: newPosts, windows: newWindows }) => {
      if (controller.signal.aborted) return;
      setPosts(newPosts); setWindows(newWindows);
      setSelectedWindowId(current => current === 0 || newWindows.some(w => w.id === current) ? current :
        newWindows.find(w => windowAcceptsPosts(w))?.id ?? newWindows.find(windowAllowsPostCreation)?.id ?? newWindows[0]?.id ?? 0);
    }).catch(err => { if (!controller.signal.aborted) setError(recruitmentError(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const scheduleTimes = useMemo(() => {
    const deadlines = posts.flatMap(post =>
      post.status === 'PUBLISHED' && post.deadlineAt ? [post.deadlineAt] : [],
    );
    return windows.flatMap(window => [
      window.postingStartsAt ?? window.startsAt,
      window.postingDeadlineAt ?? window.endsAt,
      window.applicationStartsAt ?? window.startsAt,
      window.applicationEndsAt ?? window.endsAt,
      window.resultsEndsAt ?? window.endsAt,
      window.endsAt,
    ]).concat(deadlines).map(time => Date.parse(time));
  }, [windows, posts]);

  useEffect(() => {
    // Cập nhật giao diện tại mốc mở hoặc đóng gần nhất và đồng bộ lại đồng hồ mỗi 30 giây.
    const nextTime = scheduleTimes.reduce(
      (earliest, time) => time > now && time < earliest ? time : earliest,
      Infinity,
    );
    const delay = Math.min(30_000, nextTime - now + 20);
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [scheduleTimes, now]);
  const periodFilteredWindows = useMemo(
    () => windows.filter(window => !periodStatusFilter || window.periodStatus === periodStatusFilter),
    [windows, periodStatusFilter],
  );
  const periodFilteredWindowIds = useMemo(
    () => new Set(periodFilteredWindows.map(window => window.id)),
    [periodFilteredWindows],
  );
  const windowsById = useMemo(() => new Map(windows.map(window => [window.id, window])), [windows]);
  const selectedWindow = windowsById.get(selectedWindowId);
  const postingStartsAt = selectedWindow?.postingStartsAt ?? selectedWindow?.startsAt;
  const postingDeadlineAt = selectedWindow?.postingEndsAt ?? selectedWindow?.postingDeadlineAt ?? selectedWindow?.endsAt;
  const creationWindows = useMemo(() => windows.filter(windowAllowsPostCreation), [windows]);
  const canCreate = creationWindows.length > 0
    && (selectedWindow ? windowAllowsPostCreation(selectedWindow) : periodStatusFilter !== 'CLOSED');
  const displayStatuses = useMemo(
    () => new Map(posts.map(post => [post.id, recruitmentDisplayStatus(post, windowsById.get(post.windowId), now)])),
    [posts, windowsById, now],
  );
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('vi');
    return posts.filter(post => (selectedWindowId <= 0 || post.windowId === selectedWindowId)
      && (!periodStatusFilter || periodFilteredWindowIds.has(post.windowId))
      && (!status || displayStatuses.get(post.id) === status) && (!query || [post.title, post.content, post.periodCode,
      ...(post.positions ?? []).flatMap(p => [p.title, p.description, p.requiredSkills, p.preferredSkills, p.suitableMajors, p.otherRequirements, p.location])]
      .some(value => value?.toLocaleLowerCase('vi').includes(query))))
      .sort((a, b) => postActivityTime(b) - postActivityTime(a) || b.id - a.id);
  }, [posts, search, status, selectedWindowId, periodStatusFilter, periodFilteredWindowIds, displayStatuses]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const firstResult = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(firstResult, firstResult + PAGE_SIZE);
  const pageNumbers = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, totalPages])]
    .filter(number => number >= 1 && number <= totalPages);
  const changePage = (next: number) => {
    if (next === currentPage) return;
    setPage(next);
    listHeading.current?.focus({ preventScroll: true });
    listHeading.current?.scrollIntoView({ block: 'start' });
  };
  const totals = useMemo(() => recruitmentTotals(filtered), [filtered]);
  // Phản ánh tin vừa lưu ngay trên danh sách rồi đồng bộ số liệu với API.
  const onSaved = (post: RecruitmentPost) => {
    notifyEnterprise(post.status === 'PUBLISHED'
      ? `Đã công bố tin “${post.title}”. Sinh viên có thể xem ngay.`
      : `Đã lưu tin “${post.title}”. Trạng thái: ${recruitmentStatusLabels[post.status]}.`);
    setPosts(current => [...current.filter(item => item.id !== post.id), post]);
    setSelectedWindowId(post.windowId); setEditor(null); setPage(1); setSearch(''); selectStatus('');
    refresh(); reloadProfile();
  };

  // Kiểm tra quyền thao tác theo trạng thái tin và đợt đăng, sau đó yêu cầu xác nhận.
  const changePost = async (post: RecruitmentPost, action: 'publish' | 'delete') => {
    if (actionBusy !== null) return;
    const lockReason = action === 'publish' ? postPublishLockReason(post, windowsById.get(post.windowId)) : postDeleteLockReason(post);
    if (lockReason) { notifyEnterprise(lockReason, 'warning'); return; }
    const confirmation = action === 'publish' ? 'Sinh viên sẽ thấy tin sau khi công bố. Sau đó, bạn không thể xóa tin.'
      : `Tin nháp “${post.title}” và toàn bộ dữ liệu riêng liên quan sẽ bị xóa vĩnh viễn, không thể khôi phục. Vị trí còn được tin khác hoặc lịch sử OJT sử dụng sẽ được giữ lại.`;
    if (!await feedback.confirm({ message: confirmation, title: action === 'publish' ? 'Công bố tin tuyển dụng?' : 'Xóa hoàn toàn tin nháp?', confirmLabel: action === 'publish' ? 'Công bố tin' : 'Xóa hoàn toàn', tone: action === 'delete' ? 'danger' : 'warning' })) return;
    setActionBusy(post.id);
    try {
      if (action === 'delete') {
        const response = await enterpriseService.deleteRecruitmentPost(post.id);
        if (!response.success || !response.data.deleted) throw new Error('Chưa xóa được tin tuyển dụng.');
        setPosts(current => current.filter(item => item.id !== post.id));
        setDetailPost(current => current?.id === post.id ? null : current);
        refresh();
        notifyEnterprise(`Đã xóa hoàn toàn tin nháp “${post.title}” và dữ liệu riêng liên quan.`);
      } else {
        const response = await enterpriseService.publishRecruitmentPost(post.id);
        if (!response.success || !response.data) throw new Error('Chưa cập nhật được trạng thái tin.');
        setPosts(current => current.map(item => item.id === post.id ? response.data : item));
        setPage(1);
        if (status === 'DRAFT') selectStatus('');
        refresh();
        notifyEnterprise(`Đã công bố tin “${post.title}”. Sinh viên có thể xem ngay.`);
      }
      reloadProfile();
    } catch (err) { notifyEnterprise(recruitmentError(err), 'error'); refresh(); }
    finally { setActionBusy(null); }
  };

  const hasListFilters = Boolean(search.trim() || status || periodStatusFilter);
  const recruitingCount = filtered.filter(post => displayStatuses.get(post.id) === 'RECRUITING').length;
  const phases = [
    { label: 'Đăng và công bố tin', start: postingStartsAt, end: postingDeadlineAt },
    { label: 'Sinh viên ứng tuyển', start: selectedWindow?.applicationStartsAt, end: selectedWindow?.applicationEndsAt },
    { label: 'Xét tuyển và phản hồi', start: selectedWindow?.resultsStartsAt, end: selectedWindow?.resultsEndsAt },
  ];

  return <div className="mx-auto w-full min-w-0 max-w-[1440px] space-y-5 pb-8 font-sans">
    <header className="enterprise-hero recruitment-hero relative overflow-hidden text-[var(--ojt-surface)]">
      <div className="relative z-10 min-w-0">
        <h1 className="break-words font-semibold">Tin tuyển dụng</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ojt-banner-text)]">Quản lý tin và chỉ tiêu tuyển dụng thực tập.</p>
      </div>
    </header>

    {loading ? <div role="status" className="enterprise-screen-panel flex items-center justify-center gap-3 px-4 py-16 text-sm text-slate-600">
      <Loader2 size={20} aria-hidden="true" className="shrink-0 text-orange-700 motion-safe:animate-spin" />Đang tải tin tuyển dụng và lịch đăng tin…
    </div> : error ? <div role="alert" className="enterprise-screen-panel px-5 py-12 text-center">
      <AlertCircle size={22} aria-hidden="true" className="mx-auto mb-2 text-rose-700" />
      <p className="text-sm text-rose-800">{error}</p>
      <button type="button" onClick={refresh} className={`mt-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-orange-800 hover:bg-orange-50 ${actionFocus}`}>Thử lại</button>
    </div> : <div className="space-y-5">
      <dl aria-label="Tổng quan kết quả tuyển dụng" className="partner-stat-grid grid-cols-2 sm:grid-cols-4">
        {[
          { label: 'Tin phù hợp', value: filtered.length, detail: `${recruitingCount} đang tuyển` },
          { label: 'Vị trí tuyển', value: totals.positions },
          { label: 'Tổng chỉ tiêu', value: totals.capacity },
          { label: 'Chỗ còn lại', value: totals.remaining },
        ].map(({ label, value, detail }) => <div key={label} className="partner-stat-card" data-priority={label === 'Chỗ còn lại'}>
          <dt className="text-xs font-medium text-slate-600">{label}</dt>
          <dd className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className={`enterprise-metric-value ${label === 'Chỗ còn lại' ? 'text-[var(--ojt-menu-accent-ink)]' : 'text-[var(--ojt-accent)]'}`}>{value}</span>
            {detail && <span className="text-xs tabular-nums text-slate-600">{detail}</span>}
          </dd>
        </div>)}
      </dl>

      <section aria-labelledby="recruitment-schedule-title" className="enterprise-screen-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-800"><CalendarDays size={18} aria-hidden="true" /></span>
          <h2 id="recruitment-schedule-title" className="font-bold text-slate-900">Lịch tuyển dụng</h2>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="min-w-0">
            <label htmlFor="recruitment-period-status" className="mb-1.5 block text-xs font-medium text-slate-600">Trạng thái học kỳ</label>
            <select id="recruitment-period-status" value={periodStatusFilter}
              onChange={e => {
                const value = e.target.value;
                setPeriodStatusFilter(value === 'ACTIVE' || value === 'CLOSED' ? value : '');
                setSelectedWindowId(0);
                setPage(1);
              }}
              className={controlClass}>
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">{enterprisePeriodLabels.ACTIVE}</option>
              <option value="CLOSED">{enterprisePeriodLabels.CLOSED}</option>
            </select>
          </div>
          <div className="min-w-0">
            {windows.length > 0 ? <>
              <label htmlFor="recruitment-window-view" className="mb-1.5 block text-xs font-medium text-slate-600">Đợt đăng tin</label>
              <select id="recruitment-window-view" value={selectedWindowId}
                onChange={e => { setSelectedWindowId(Number(e.target.value)); setPage(1); }}
                className={controlClass}>
                <option value="0">Tất cả đợt đăng tin</option>
                {periodFilteredWindows.map(window => <option key={window.id} value={window.id}>{window.name}{window.periodCode ? ` (${window.periodCode})` : ''}</option>)}
              </select>
            </> : <p className="text-sm text-slate-600 sm:pt-7">QHDN chưa thiết lập đợt đăng tin.</p>}
          </div>
        </div>

        {selectedWindow && <ol aria-label="Ba hạn của đợt tuyển dụng" className="mt-4 grid overflow-hidden rounded-xl border border-orange-100 bg-orange-50/60 divide-y divide-orange-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {phases.map(({ label, start, end }, index) => {
            const active = selectedWindow.periodStatus === 'ACTIVE' && selectedWindow.status === 'OPEN'
              && start && end && Date.parse(start) <= now && now < Date.parse(end);

            return <li key={label} className="min-w-0 px-3 py-2.5 sm:px-4">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${active ? 'bg-orange-100 text-orange-900' : 'bg-orange-50 text-orange-800'}`}>Hạn {index + 1}</span>
                <span className="text-xs font-semibold text-slate-800">{label}</span>
                {active && <span className="sr-only">Đang diễn ra</span>}
              </div>
              <dl className="mt-1 grid text-xs leading-5 tabular-nums text-slate-600">
                <div className="flex flex-wrap gap-x-1"><dt>Mở</dt><dd>{start ? <time dateTime={start}>{formatRecruitmentDateTime(start)}</time> : '—'}</dd></div>
                <div className="flex flex-wrap gap-x-1"><dt>Đến</dt><dd className="font-semibold text-slate-800">{end ? <time dateTime={end}>{formatRecruitmentDateTime(end)}</time> : '—'}</dd></div>
              </dl>
            </li>;
          })}
        </ol>}

        {!canCreate && <p id="recruitment-create-hint" className="mt-3 text-sm text-amber-900">
          {!creationWindows.length ? 'Chưa có đợt đăng tin khả dụng trong học kỳ đang diễn ra.' : 'Chọn đợt đăng tin thuộc học kỳ đang diễn ra để tạo tin.'}
        </p>}
        {selectedWindow?.periodStatus === 'ACTIVE' && selectedWindow.editLockCode === 'RECRUITMENT_EDIT_LOCKED_BY_OJT_REGISTRATION' && <p role="status" className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <LockKeyhole size={16} aria-hidden="true" className="mt-0.5 shrink-0" />Sinh viên đang đăng ký hoặc xét tuyển. Bạn vẫn có thể chỉnh sửa và lưu tin nháp.
        </p>}
      </section>

      <section aria-labelledby="recruitment-list-title" className="enterprise-screen-panel">
        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 ref={listHeading} tabIndex={-1} id="recruitment-list-title" className="scroll-mt-4 text-lg font-bold tracking-tight text-slate-900 focus:outline-none">Danh sách tin tuyển dụng</h2>
              <p className="mt-1 text-xs text-slate-600">Tin mới nhất hiển thị trước</p>
            </div>
            <button type="button" disabled={!canCreate}
              aria-describedby={!canCreate ? 'recruitment-create-hint' : undefined}
              onClick={() => setEditor({ post: null })}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-orange-700 px-4 text-sm font-semibold text-white hover:bg-orange-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 active:bg-orange-900 disabled:cursor-not-allowed disabled:opacity-60">
              <Plus size={18} aria-hidden="true" />Tạo tin tuyển dụng
            </button>
          </div>
          <div className="grid grid-cols-1 items-center gap-2 min-[390px]:grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(9rem,12rem)_auto]">
            <div className="relative min-w-0 min-[390px]:col-span-2 sm:col-span-1">
              <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input aria-label="Tìm tin tuyển dụng" type="search" placeholder="Tìm tin hoặc vị trí…" value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }} className={`${controlClass} !pl-9`} />
            </div>
            <select aria-label="Lọc trạng thái tin" value={status} onChange={e => { setPage(1); selectStatus(e.target.value); }} className={controlClass}>
              <option value="">Tất cả trạng thái tin</option>
              {currentStatuses.map(value => <option key={value} value={value}>{recruitmentDisplayStatusLabels[value]}</option>)}
            </select>
            <div role="group" aria-label="Kiểu hiển thị tin tuyển dụng" className="inline-flex w-fit gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {([{ id: 'table', label: 'Bảng', Icon: List }, { id: 'cards', label: 'Thẻ', Icon: Grid2X2 }] as const).map(({ id, label, Icon }) => (
                <button key={id} type="button" aria-pressed={listView === id} onClick={() => setListView(id)}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-md border px-2.5 text-sm font-semibold ${actionFocus} ${listView === id ? 'border-orange-200 bg-orange-50 text-orange-900' : 'border-transparent text-slate-600 hover:bg-slate-100'}`}>
                  <Icon size={16} aria-hidden="true" />{label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {!visible.length ? <div className="px-5 py-12 text-center">
          <BriefcaseBusiness size={26} aria-hidden="true" className="mx-auto mb-3 text-slate-500" />
          <h3 className="font-semibold text-slate-800">{hasListFilters ? 'Không có tin phù hợp' : selectedWindow ? 'Đợt này chưa có tin tuyển dụng' : 'Chưa có tin tuyển dụng'}</h3>
          {hasListFilters ? <p className="mt-1 text-sm text-slate-600">Thử đổi từ khóa hoặc trạng thái.</p>
            : !selectedWindow && canCreate && <p className="mt-1 text-sm text-slate-600">Tạo tin đầu tiên để bắt đầu tuyển thực tập sinh.</p>}
          {selectedWindow && <button type="button" onClick={() => { setSelectedWindowId(0); setPage(1); }}
            className={`mt-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-orange-800 hover:bg-orange-50 ${actionFocus}`}>Xem tất cả đợt đăng tin</button>}
        </div> : <div aria-label="Các tin phù hợp" className={listView === 'cards'
          ? 'grid grid-cols-1 gap-3 bg-slate-50/60 p-3 sm:grid-cols-2 sm:p-5 xl:grid-cols-3'
          : 'divide-y divide-slate-200 [--job-list-columns:minmax(0,2fr)_minmax(4.75rem,0.8fr)_minmax(3.25rem,0.7fr)_minmax(5rem,0.8fr)_11rem] xl:[--job-list-columns:minmax(0,2fr)_minmax(5.5rem,0.8fr)_minmax(4.5rem,0.7fr)_minmax(6.5rem,0.8fr)_11rem]'}>
          {listView === 'table' && <div aria-hidden="true" className="hidden grid-cols-[var(--job-list-columns)] items-center gap-3 bg-slate-50 px-5 py-3 text-xs font-semibold text-slate-600 lg:grid xl:gap-4">
            <span>Tin và vị trí</span><span>Trạng thái</span><span>Còn trống / Chỉ tiêu</span><span>Hạn ứng tuyển</span><span className="text-right">Thao tác</span>
          </div>}
          {visible.map(post => <RecruitmentPostCard key={post.id} view={listView} post={post} displayStatus={displayStatuses.get(post.id) ?? post.status} window={windowsById.get(post.windowId)} busy={actionBusy !== null} now={now}
            onView={() => setDetailPost(post)} onEdit={() => setEditor({ post })} onAction={action => void changePost(post, action)} />)}
        </div>}
        {visible.length > 0 && <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5">
          <p role="status" className="text-sm tabular-nums text-slate-600">Đang xem <strong className="font-semibold text-slate-900">{firstResult + 1}–{firstResult + visible.length}</strong> / {filtered.length} tin</p>
          {totalPages > 1 && <nav aria-label="Phân trang tin tuyển dụng" className="flex flex-wrap items-center gap-1">
            <button type="button" aria-label="Trang trước" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)} className={`inline-flex size-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-35 ${actionFocus}`}><ChevronLeft size={18} /></button>
            {pageNumbers.map((number, index) => <span key={number} className="inline-flex items-center gap-1">
              {index > 0 && number - pageNumbers[index - 1] > 1 && <span className="px-1 text-sm text-slate-600" aria-hidden="true">…</span>}
              <button type="button" aria-label={`Trang ${number}`} aria-current={number === currentPage ? 'page' : undefined} onClick={() => changePage(number)}
                className={`size-10 rounded-lg text-sm font-semibold tabular-nums ${actionFocus} ${number === currentPage ? 'border border-orange-200 bg-orange-50 text-orange-900' : 'text-slate-700 hover:bg-slate-100'}`}>{number}</button>
            </span>)}
            <button type="button" aria-label="Trang sau" disabled={currentPage === totalPages} onClick={() => changePage(currentPage + 1)} className={`inline-flex size-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-35 ${actionFocus}`}><ChevronRight size={18} /></button>
          </nav>}
        </footer>}
      </section>
    </div>}
    {feedback.dialog}
    {detailPost && <RecruitmentPostDetailsDialog post={detailPost} displayStatus={displayStatuses.get(detailPost.id) ?? detailPost.status} lockReason={postEditLockReason(detailPost, windowsById.get(detailPost.windowId))} onClose={() => setDetailPost(null)}
      onEdit={() => { setDetailPost(null); setEditor({ post: detailPost }); }} />}
    {editor && <RecruitmentPostDialog windows={editor.post ? windows : creationWindows} initialWindowId={selectedWindow?.id} post={editor.post} now={now} onClose={() => setEditor(null)} onSaved={onSaved} />}
  </div>;
}

export default EnterpriseJobs;
