import { OJT_ELIGIBILITY_PAGE_SIZE, useEducationOjtEligibility } from '@/hooks/education/useEducationOjtEligibility';
import { useEducationStudentCredits } from '@/hooks/education/useEducationStudentCredits';
import { PageBanner } from '@/components/common/PageBanner';
import { educationOjtReason } from '@/utils/education/educationOjtReason';
import { ojtDisplayStatusLabels, sortOjtTargets, type OjtSortDirection, type OjtSortKey } from '@/utils/education/educationOjtSorting';
import { ArrowDown, ArrowUp, ArrowUpDown, CheckCircle2, CircleCheck, CircleX, Clock3, Eye, FilterX, Search, ShieldCheck, Users, X } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';
import { ojtSourceLabels, type OjtSourceKey } from '@/utils/education/ojtEligibilityLoad';

const EducationOjtConditions: React.FC = () => {
  const { runAll, visible, pages, statusByStudent, statusCounts, targets, loading, retrying, dataLoaded, sourceLoaded, sourceErrors, retryFailedSources, busy, error, results, savedResults, failures, search, setSearch, filter, setFilter, cohortFilter, setCohortFilter, setPage, currentPage, selectionLocked } = useEducationOjtEligibility();
  const failedSources = Object.entries(sourceErrors) as [OjtSourceKey, NonNullable<(typeof sourceErrors)[OjtSourceKey]>][];
  const [detailStudentId, setDetailStudentId] = React.useState<number | null>(null);
  const detailTarget = targets.find(target => target.student.id === detailStudentId);
  const detailSaved = detailStudentId === null ? undefined : savedResults[detailStudentId];
  React.useEffect(() => {
    if (detailStudentId === null) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setDetailStudentId(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailStudentId]);
  const detailResult = detailStudentId === null ? undefined : results[detailStudentId];
  const [sortKey, setSortKey] = React.useState<OjtSortKey | null>(null);
  const [sortDirection, setSortDirection] = React.useState<OjtSortDirection>('asc');
  const sortingCredits = sortKey === 'credits';
  const pageStart = (currentPage - 1) * OJT_ELIGIBILITY_PAGE_SIZE;
  const pageEnd = pageStart + OJT_ELIGIBILITY_PAGE_SIZE;
  const sortContext = React.useMemo(() => ({ results, failures, statuses: statusByStudent }), [results, failures, statusByStudent]);
  const pageOrder = React.useMemo(() =>
    sortOjtTargets(visible, sortingCredits ? null : sortKey, sortDirection, sortContext),
    [visible, sortKey, sortDirection, sortContext, sortingCredits],
  );
  const creditIds = React.useMemo(() => {
    const rows = sortingCredits ? visible : pageOrder.slice(pageStart, pageEnd);
    return [...rows.map(row => row.student.id), ...(detailStudentId === null ? [] : [detailStudentId])];
  }, [sortingCredits, visible, pageOrder, pageStart, pageEnd, detailStudentId]);
  const { credits: academicCredits, failures: creditFailures, loading: loadingCredits, retry: retryCreditFailures } = useEducationStudentCredits(creditIds);
  const sortedVisible = React.useMemo(() => sortingCredits && !loadingCredits
    ? sortOjtTargets(visible, 'credits', sortDirection, { ...sortContext, academicCredits })
    : pageOrder, [sortingCredits, loadingCredits, visible, sortDirection, sortContext, academicCredits, pageOrder]);
  const sortBy = (key: OjtSortKey) => {
    if (sortKey !== key) { setSortKey(key); setSortDirection('asc'); }
    else if (sortDirection === 'asc') setSortDirection('desc');
    else { setSortKey(null); setSortDirection('asc'); }
    setPage(1);
  };
  const hasStaleResults = sourceLoaded.results && Object.values(savedResults).some(result => result.isStale);
  const otherStatuses = [
    ['Gặp lỗi', statusCounts.ERROR], ['Cần xét lại', statusCounts.STALE], ['Không hoạt động', statusCounts.INACTIVE],
  ] as const;
  const visibleOtherStatuses = otherStatuses.filter(([, count]) => count > 0);
  return <div className="space-y-5">
    <PageBanner variant="education" title="Xét điều kiện đi OJT" description="Đối chiếu tín chỉ tích lũy với ngưỡng được cấu hình riêng cho từng khung chương trình." badge="Phòng Đào tạo" />

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-orange-50/40 px-5 py-5 sm:px-6">
        <div className="flex min-w-0 items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-700"><ShieldCheck size={21}/></span><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Xét theo hồ sơ từng sinh viên</p><h2 className="mt-1 font-bold text-slate-900">Ngưỡng lấy theo khung chương trình đang học</h2><p className="mt-1 text-xs text-slate-500">Tín chỉ loại trừ GDTC, GDQP-AN và học phần nhạc cụ.</p></div></div>
        <div className="flex flex-wrap items-center gap-2"><Link to="/education/ojt-policy" className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700">Xem ngưỡng các khung</Link><button type="button" onClick={() => void runAll()} disabled={loading || busy || selectionLocked} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"><CheckCircle2 size={17}/>{busy ? 'Đang xét…' : 'Xét toàn bộ'}</button></div>
      </div>
      {(error || failedSources.length > 0 || creditFailures.length > 0 || hasStaleResults || (sortingCredits && loadingCredits)) && <div className="space-y-2 p-4 sm:px-6">
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {failedSources.length > 0 && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><p className="font-medium">Chưa tải được một số dữ liệu. Dữ liệu đã tải thành công vẫn được giữ nguyên{dataLoaded ? '.' : '; hiện chưa thể xét.'}</p><ul className="mt-2 space-y-1">{failedSources.map(([key, issue]) => <li key={key}>• {ojtSourceLabels[key]}: {issue.message}</li>)}</ul><button type="button" disabled={retrying || busy} onClick={() => void retryFailedSources()} className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-medium hover:bg-red-100 disabled:opacity-50">{retrying ? 'Đang thử tải lại…' : 'Thử tải lại dữ liệu'}</button></div>}
        {sortingCredits && loadingCredits && <p role="status" className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">Đang tải tín chỉ để sắp xếp toàn bộ kết quả lọc…</p>}
        {creditFailures.length > 0 && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Chưa tải được tín chỉ học tập của {creditFailures.length} sinh viên từ hồ sơ. <button type="button" disabled={loadingCredits} onClick={retryCreditFailures} className="ml-2 underline disabled:opacity-50">Thử tải lại</button></div>}
        {hasStaleResults && <p role="status" className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">Có kết quả đã cũ do dữ liệu học vụ hoặc điều kiện OJT thay đổi. Hãy xét lại trước khi sử dụng.</p>}
      </div>}
    </section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{[
      { label: 'Tổng sinh viên', count: targets.length, Icon: Users, tone: 'bg-slate-100 text-slate-700', value: 'text-slate-900' },
      { label: 'Sinh viên đã xét', count: targets.filter(target => Boolean(savedResults[target.student.id])).length, Icon: CheckCircle2, tone: 'bg-blue-50 text-blue-700', value: 'text-blue-700' },
      { label: 'Đủ điều kiện', count: statusCounts.ELIGIBLE, Icon: CircleCheck, tone: 'bg-emerald-50 text-emerald-700', value: 'text-emerald-700' },
      { label: 'Chưa đủ điều kiện', count: statusCounts.NOT_ELIGIBLE, Icon: CircleX, tone: 'bg-rose-50 text-rose-700', value: 'text-rose-700' },
      { label: 'Chưa xét', count: statusCounts.PENDING, Icon: Clock3, tone: 'bg-amber-50 text-amber-700', value: 'text-amber-700' },
    ].map(({label, count, Icon, tone, value}) => <article key={label} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={19}/></span><div className="min-w-0"><p className="text-xs font-medium text-slate-500">{label}</p><p className={`mt-1 text-2xl font-bold tabular-nums ${value}`}>{loading || !sourceLoaded.students || (label !== 'Tổng sinh viên' && !sourceLoaded.results) ? '—' : count}</p></div></article>)}
    </section>
    {!loading && visibleOtherStatuses.length > 0 && <p className="-mt-2 text-xs text-slate-600">Trạng thái cần lưu ý: {visibleOtherStatuses.map(([label, count]) => `${label} ${count}`).join(' · ')}.</p>}
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="space-y-4 border-b border-slate-200 bg-gradient-to-r from-slate-50/80 via-white to-white p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-base font-bold text-slate-900">Danh sách sinh viên</h2><p className="mt-1 text-xs text-slate-500">Tra cứu kết quả theo hồ sơ học vụ và ngưỡng tín chỉ từng khung.</p></div><span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-600">{sourceLoaded.students ? `${visible.length} kết quả` : 'Đang tải…'}</span></div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px_180px]"><label className="grid gap-1.5 text-xs font-semibold text-slate-600">Tìm sinh viên
          <span className="relative block"><Search size={16} className="absolute left-3 top-3 text-slate-400" aria-hidden="true"/><input aria-label="Tìm sinh viên" value={search} onChange={e => setSearch(e.target.value)} placeholder="Mã sinh viên hoặc họ tên" className="min-h-11 w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-9 text-sm font-normal outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100"/>{search && <button type="button" onClick={() => setSearch('')} aria-label="Xóa nội dung tìm kiếm" className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={16}/></button>}</span>
        </label><label className="grid gap-1.5 text-xs font-semibold text-slate-600">Khóa
          <select aria-label="Lọc theo khóa" disabled={!sourceLoaded.students} value={cohortFilter} onChange={event => setCohortFilter(event.target.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50"><option value="ALL">Tất cả khóa</option>{[...new Set(targets.map(target => target.student.cohort?.code).filter((code): code is string => Boolean(code)))].sort((a, b) => a.localeCompare(b, 'vi')).map(code => <option key={code} value={code}>{code}</option>)}</select>
        </label><label className="grid gap-1.5 text-xs font-semibold text-slate-600">Lọc theo kết quả
          <select aria-label="Lọc kết quả OJT" disabled={!sourceLoaded.students} value={filter} onChange={e => setFilter(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50"><option value="ALL">Tất cả sinh viên cần xét</option><option value="ELIGIBLE" disabled={!sourceLoaded.results}>Đủ điều kiện</option><option value="NOT_ELIGIBLE" disabled={!sourceLoaded.results}>Chưa đủ điều kiện</option><option value="REVIEW_REQUIRED" disabled={!sourceLoaded.results}>Chưa đủ dữ liệu</option><option value="PENDING" disabled={!sourceLoaded.results}>Chưa xét</option><option value="ERROR" disabled={!sourceLoaded.results}>Gặp lỗi</option><option value="STALE" disabled={!sourceLoaded.results}>Cần xét lại</option><option value="INACTIVE" disabled={!sourceLoaded.results}>Không hoạt động</option></select>
        </label></div>
        {(search || filter !== 'ALL' || cohortFilter !== 'ALL') && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-500">Đang lọc {search && <>theo “{search}”</>}{(search && (filter !== 'ALL' || cohortFilter !== 'ALL')) && ' · '}{cohortFilter !== 'ALL' && `Khóa ${cohortFilter}`}{cohortFilter !== 'ALL' && filter !== 'ALL' && ' · '}{filter !== 'ALL' && ojtDisplayStatusLabels[filter as keyof typeof ojtDisplayStatusLabels]}</p><button type="button" onClick={() => { setSearch(''); setFilter('ALL'); setCohortFilter('ALL'); }} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"><FilterX size={14}/>Xóa bộ lọc</button></div>}
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1160px] text-left text-sm"><thead className="sticky top-0 border-b border-slate-200 bg-slate-50/95 text-slate-600"><tr><th scope="col" className="w-14 px-3 py-3 text-xs font-semibold">STT</th>{([
        ['Mã số sinh viên', 'studentCode'], ['Họ và tên', 'fullName'], ['Khóa', 'cohort'], ['Chương trình', 'program'], ['Tín chỉ xét', 'credits'], ['Kết quả', 'status'], ['Lý do', 'reason'],
      ] as const).map(([label, key]) => <th key={key} scope="col" aria-sort={sortKey === key ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'} className={`px-3 py-2.5 text-xs font-semibold ${key === 'cohort' || key === 'studentCode' ? 'w-36' : key === 'fullName' ? 'min-w-40' : ''}`}><button type="button" onClick={() => sortBy(key)} className="inline-flex items-center gap-1 text-left hover:text-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">{label}{sortKey === key ? sortDirection === 'asc' ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" /> : <ArrowUpDown size={13} className="text-slate-400" aria-hidden="true" />}</button></th>)}<th scope="col" className="px-3 py-2.5">Chi tiết</th></tr></thead><tbody className="divide-y divide-[#E2E8F0]">{sortedVisible.slice(pageStart, pageEnd).map((t, index) => {
        const r = results[t.student.id];
        const currentCredits = r?.earnedCredits ?? academicCredits[t.student.id];
        const requiredCredits = t.student.program?.eligibilityCredits ?? r?.rule?.minCredits;
        const nearCreditThreshold = currentCredits != null && requiredCredits != null && requiredCredits - currentCredits >= 1 && requiredCredits - currentCredits <= 3;
        const displayStatus = statusByStudent[t.student.id];
        const statusLabel = ojtDisplayStatusLabels[displayStatus];
        return <tr key={t.student.id} className={`${nearCreditThreshold ? 'bg-amber-50/60' : 'bg-white'} align-top transition-colors hover:bg-orange-50/50`}>
          <td className="px-3 py-3 text-center text-xs tabular-nums text-slate-400">{String(pageStart + index + 1).padStart(2, '0')}</td>
          <td className="whitespace-nowrap px-3 py-3 font-semibold text-orange-700">{t.student.studentCode}</td>
          <td className="min-w-40 break-words px-3 py-3 font-medium text-slate-800">{t.student.fullName}</td>
          <td className="w-36 break-words px-3 py-3"><span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">{t.student.cohort?.code ?? '—'}</span></td>
          <td className="px-3 py-3"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-medium text-slate-600">{t.student.program?.code ?? '—'}</span></td>
          <td className="whitespace-nowrap px-3 py-3 tabular-nums" title={nearCreditThreshold ? 'Còn thiếu từ 1 đến 3 tín chỉ so với ngưỡng' : undefined}><span className={`font-bold ${nearCreditThreshold ? 'text-amber-800' : 'text-slate-800'}`}>{currentCredits ?? '—'}</span>{requiredCredits != null && <span className={`mt-0.5 block text-xs ${nearCreditThreshold ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>/ {requiredCredits} tín chỉ</span>}</td>
          <td className="px-3 py-3"><span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${sourceLoaded.results && displayStatus === 'ELIGIBLE' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : sourceLoaded.results && displayStatus === 'NOT_ELIGIBLE' ? 'border-rose-100 bg-rose-50 text-rose-700' : sourceLoaded.results && displayStatus === 'ERROR' ? 'border-red-100 bg-red-50 text-red-700' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>{sourceLoaded.results ? statusLabel : 'Chưa tải kết quả'}</span></td>
          <td className="min-w-48 max-w-sm whitespace-normal break-words px-3 py-3 text-xs leading-5 text-slate-600">{sourceLoaded.results ? educationOjtReason(r, failures[t.student.id], t.reason) : 'Chưa tải được kết quả xét.'}{savedResults[t.student.id] && <span className="mt-1 block text-xs font-medium text-emerald-700">Đã lưu kết quả</span>}</td>
          <td className="px-3 py-2 text-center"><button type="button" title="Xem chi tiết" aria-label={`Xem chi tiết ${t.student.studentCode}`} onClick={() => setDetailStudentId(t.student.id)} className="inline-flex rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"><Eye size={18} aria-hidden="true" /></button></td>
        </tr>;
      })}{!visible.length && <tr><td colSpan={9} className="px-5 py-16 text-center"><span className="mx-auto grid size-11 place-items-center rounded-full bg-slate-100 text-slate-500"><FilterX size={19}/></span><p className="mt-3 font-semibold text-slate-800">{loading ? 'Đang tải danh sách…' : !sourceLoaded.students ? 'Chưa tải được danh sách sinh viên.' : 'Không có sinh viên phù hợp'}</p><p className="mt-1 text-sm text-slate-500">{!loading && sourceLoaded.students ? 'Thử đổi từ khóa hoặc trạng thái lọc.' : ''}</p></td></tr>}</tbody></table></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-500"><span>{sourceLoaded.students ? `Trang ${currentPage} / ${pages}` : 'Chưa tải được danh sách sinh viên'}</span><div className="flex gap-2"><button type="button" disabled={!sourceLoaded.students || currentPage === 1} onClick={() => setPage(currentPage - 1)} className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Trước</button><button type="button" disabled={!sourceLoaded.students || currentPage === pages} onClick={() => setPage(currentPage + 1)} className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Sau</button></div></div>
    </section>
    <p className="text-sm text-slate-500">Tra cứu tiếp tại <Link to="/education/student-status" className="text-orange-700 underline">Trạng thái sinh viên</Link>.</p>
    {detailTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[2px] sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) setDetailStudentId(null); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="ojt-detail-title" className="flex max-h-[min(88vh,760px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/70 bg-slate-50 shadow-2xl shadow-slate-950/25">
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-orange-600">Phòng Đào tạo · Xét OJT</p><h2 id="ojt-detail-title" className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Chi tiết sinh viên</h2><p className="mt-1 truncate text-sm text-slate-500">{detailTarget.student.studentCode} · {detailTarget.student.fullName}</p></div>
          <button type="button" aria-label="Đóng chi tiết" onClick={() => setDetailStudentId(null)} className="shrink-0 rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"><X size={19} /></button>
        </header>
        <div className="space-y-4 overflow-y-auto p-4 sm:p-6">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">Thông tin sinh viên</h3>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              {[["Kỳ thực tế", detailTarget.student.actualSemester == null ? "Chưa xác định" : `Kỳ ${detailTarget.student.actualSemester}`], ["Mã sinh viên", detailTarget.student.studentCode], ["Họ và tên", detailTarget.student.fullName], ["Khóa / Nhóm", `${detailTarget.student.cohort?.code ?? 'Chưa xác nhận'} / ${detailTarget.student.groupCode ?? '—'}`], ["Mã chương trình", detailTarget.student.program?.code ?? '—'], ["Kỳ chương trình hiện tại", detailTarget.student.currentSemester == null ? 'Chưa xác nhận' : `Kỳ ${detailTarget.student.currentSemester}`]].map(([label, value]) => <div key={label} className="min-w-0 rounded-lg bg-slate-50 px-3 py-2.5"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value}</dd></div>)}
            </dl>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">Thông tin học tập</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(() => { const current = detailResult?.earnedCredits ?? academicCredits[detailTarget.student.id]; const required = detailTarget.student.program?.eligibilityCredits ?? detailResult?.rule?.minCredits; const gap = current != null && required != null ? required - current : null; const near = gap != null && gap >= 1 && gap <= 3; return <div className={`rounded-lg border p-3 ${near ? 'border-amber-200 bg-amber-50' : 'border-orange-100 bg-orange-50/70'}`}><p className="text-xs font-medium leading-5 text-slate-600">Tín chỉ dùng để xét</p><p className={`mt-1 text-2xl font-bold tabular-nums ${near ? 'text-amber-800' : 'text-orange-700'}`}>{current ?? '—'} <span className="text-sm font-semibold">tín chỉ</span></p><p className={`mt-1 text-xs ${near ? 'text-amber-700' : 'text-slate-500'}`}>{near ? `Còn thiếu ${gap} tín chỉ` : 'Đã loại trừ nhóm không tính'}</p></div>; })()}
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-medium text-slate-500">Ngưỡng áp dụng</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">{detailTarget.student.program?.eligibilityCredits ?? detailResult?.rule?.minCredits ?? '—'} <span className="text-sm font-semibold">tín chỉ</span></p><p className="mt-1 break-words text-xs text-slate-500">{detailTarget.student.program?.eligibilityCredits != null ? `Theo khung ${detailTarget.student.program.code ?? 'chương trình'}` : detailResult?.rule ? `Theo kết quả xét đã lưu (phiên bản ${detailResult.rule.version})` : 'Chưa cấu hình tín chỉ cho khung chương trình'}</p></div>
            </div>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-bold text-slate-900">Kết quả xét hiện hành</h3><span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusByStudent[detailTarget.student.id] === 'ELIGIBLE' ? 'bg-emerald-100 text-emerald-800' : statusByStudent[detailTarget.student.id] === 'NOT_ELIGIBLE' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>{!sourceLoaded.results ? 'Chưa tải kết quả' : ojtDisplayStatusLabels[statusByStudent[detailTarget.student.id]]}</span></div>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 px-3 py-2.5"><dt className="text-xs font-medium text-slate-500">Kết quả đã lưu</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{!sourceLoaded.results ? 'Chưa tải được kết quả' : detailSaved ? ojtDisplayStatusLabels[detailSaved.isStale ? 'STALE' : detailSaved.status] : 'Chưa xét'}</dd></div>
              <div className="rounded-lg bg-slate-50 px-3 py-2.5"><dt className="text-xs font-medium text-slate-500">Tình trạng lưu</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{detailSaved ? 'Đã lưu kết quả' : 'Chưa có kết quả đã lưu'}</dd></div>
              <div className="rounded-lg bg-slate-50 px-3 py-2.5 sm:col-span-2"><dt className="text-xs font-medium text-slate-500">Lý do chi tiết</dt><dd className="mt-1 text-sm leading-6 text-slate-800">{educationOjtReason(detailResult, failures[detailTarget.student.id], detailTarget.reason)}</dd></div>
              <div className="rounded-lg bg-slate-50 px-3 py-2.5 sm:col-span-2"><dt className="text-xs font-medium text-slate-500">Thời gian xét</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{detailResult?.checkedAt ? new Date(detailResult.checkedAt).toLocaleString('vi-VN') : 'Chưa có dữ liệu xác nhận'}</dd></div>
            </dl>
          </section>
        </div>
        <footer className="flex justify-end border-t border-slate-200 bg-white px-5 py-3 sm:px-7"><button type="button" onClick={() => setDetailStudentId(null)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500">Đóng</button></footer>
      </div>
    </div>}
  </div>;
};
export default EducationOjtConditions;
