import { OJT_ELIGIBILITY_PAGE_SIZE, useEducationOjtEligibility } from '@/hooks/education/useEducationOjtEligibility';
import { useEducationStudentCredits } from '@/hooks/education/useEducationStudentCredits';
import { PageBanner } from '@/components/common/PageBanner';
import { educationFilterClass, educationInputClass, educationPanelBodyClass, educationPanelClass, educationPrimaryButtonClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/utils/education/educationWorkspaceUi';
import { EducationPagination } from '@/components/education/EducationPagination';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableSortClass, educationTableActionClass, educationTableCodeClass } from '@/utils/education/educationTableUi';
import { EducationNotice, EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';
import { EducationStatCard } from '@/components/education/EducationStatCard';
import { EducationDialogPortal } from '@/components/education/EducationDialogPortal';
import { educationDialogBackdropClass, educationDialogBodyClass, educationDialogCloseClass, educationDialogFooterClass, educationDialogHeaderClass, educationDialogPanelClass, educationDialogTitleClass, educationFormHintClass, educationFormSectionClass, educationLabelClass } from '@/utils/education/educationFormUi';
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
  const hasStaleResults = sourceLoaded.results && targets.some(target => savedResults[target.student.id]?.isStale);
  const otherStatuses = [
    ['Gặp lỗi', statusCounts.ERROR],
    ['Cần xét lại', statusCounts.STALE], ['Không hoạt động', statusCounts.INACTIVE],
  ] as const;
  const visibleOtherStatuses = otherStatuses.filter(([, count]) => count > 0);
  const assessedCount = statusCounts.ELIGIBLE + statusCounts.NOT_ELIGIBLE + statusCounts.REVIEW_REQUIRED;
  return <div className="min-w-0 max-w-full space-y-5">
    <PageBanner variant="education" title="Xét điều kiện đi OJT" description="Đối chiếu tín chỉ tích lũy với ngưỡng được cấu hình riêng cho từng khung chương trình." badge="Phòng Đào tạo" />

    <section className={educationPanelClass}>
      <div className={`${educationSectionHeaderClass} flex flex-wrap items-center justify-between gap-5`}>
        <div className="flex min-w-0 items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-orange-50 text-orange-700"><ShieldCheck size={20} aria-hidden="true" /></span><div className="min-w-0"><h2 className="break-words font-semibold text-slate-900">Ngưỡng lấy theo khung chương trình đang học</h2><p className="mt-1 text-xs leading-5 text-slate-500">Xét theo hồ sơ từng sinh viên. Tín chỉ loại trừ GDTC, GDQP-AN và học phần nhạc cụ.</p></div></div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto"><Link to="/education/ojt-policy" className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>Xem ngưỡng các khung</Link><button type="button" onClick={() => void runAll()} disabled={loading || busy || selectionLocked} className={`${educationPrimaryButtonClass} w-full sm:w-auto`}><CheckCircle2 size={17}/>{busy ? 'Đang xét…' : 'Xét toàn bộ'}</button></div>
      </div>
      {(error || failedSources.length > 0 || creditFailures.length > 0 || hasStaleResults || (sortingCredits && loadingCredits)) && <div className={`${educationPanelBodyClass} space-y-2`}>
        {error && <ErrorNotice message={error} />}
        {failedSources.length > 0 && <EducationNotice tone="error" title="Chưa tải được một số dữ liệu" action={<button type="button" disabled={retrying || busy} onClick={() => void retryFailedSources()} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>{retrying ? 'Đang thử tải lại…' : 'Thử tải lại dữ liệu'}</button>}><p>Dữ liệu đã tải thành công vẫn được giữ nguyên{dataLoaded ? '.' : '; hiện chưa thể xét.'}</p><ul className="mt-2 list-inside list-disc space-y-1">{failedSources.map(([key, issue]) => <li key={key}>{ojtSourceLabels[key]}: {issue.message}</li>)}</ul></EducationNotice>}
        {sortingCredits && loadingCredits && <LoadingState title="Đang tải tín chỉ để sắp xếp toàn bộ kết quả lọc…" compact />}
        {creditFailures.length > 0 && <EducationNotice tone="warning" action={<button type="button" disabled={loadingCredits} onClick={retryCreditFailures} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>Thử tải lại</button>}>Chưa tải được tín chỉ học tập của {creditFailures.length} sinh viên từ hồ sơ.</EducationNotice>}
        {hasStaleResults && <EducationNotice tone="warning" role="status">Có kết quả đã cũ do dữ liệu học vụ hoặc điều kiện OJT thay đổi. Hãy xét lại trước khi sử dụng.</EducationNotice>}
      </div>}
    </section>

    <section className="grid min-w-0 gap-4 sm:grid-cols-2 2xl:grid-cols-5">
      <div className="min-w-0"><EducationStatCard label="Tổng sinh viên" value={loading || !sourceLoaded.students ? '—' : targets.length} icon={<Users size={21}/>} tone="slate" /></div>
      <div className="min-w-0"><EducationStatCard label="Sinh viên đã xét" value={loading || !sourceLoaded.students || !sourceLoaded.results ? '—' : assessedCount} icon={<CheckCircle2 size={21}/>} tone="blue" /></div>
      <div className="min-w-0"><EducationStatCard label="Đủ điều kiện" value={loading || !sourceLoaded.students || !sourceLoaded.results ? '—' : statusCounts.ELIGIBLE} icon={<CircleCheck size={21}/>} tone="emerald" /></div>
      <div className="min-w-0"><EducationStatCard label="Chưa đủ điều kiện" value={loading || !sourceLoaded.students || !sourceLoaded.results ? '—' : statusCounts.NOT_ELIGIBLE} icon={<CircleX size={21}/>} tone="rose" /></div>
      <div className="min-w-0"><EducationStatCard label="Chưa xét" value={loading || !sourceLoaded.students || !sourceLoaded.results ? '—' : statusCounts.PENDING} icon={<Clock3 size={21}/>} tone="amber" /></div>
    </section>
    {!loading && visibleOtherStatuses.length > 0 && <EducationNotice tone="warning" role="status" title="Trạng thái cần lưu ý">{visibleOtherStatuses.map(([label, count]) => `${label} ${count}`).join(' · ')}.</EducationNotice>}
    <section className={educationPanelClass}>
      <div className={`${educationSectionHeaderClass} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600"><Users size={20} aria-hidden="true"/></span><div><h2 className="text-base font-bold text-slate-900">Danh sách sinh viên</h2><p className="mt-1 text-xs text-slate-500">Tra cứu kết quả theo hồ sơ học vụ và ngưỡng tín chỉ từng khung.</p></div></div><span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-600">{sourceLoaded.students ? `${visible.length} kết quả` : 'Đang tải…'}</span>
      </div>
      <div className={educationPanelBodyClass}><div className={`${educationFilterClass} space-y-4`}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]"><label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600 sm:col-span-2 xl:col-span-1">Tìm sinh viên
          <span className="relative block"><Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true"/><input aria-label="Tìm sinh viên" value={search} onChange={e => setSearch(e.target.value)} placeholder="Mã sinh viên hoặc họ tên" className={`${educationInputClass} pl-10 pr-11 font-normal`}/>{search && <button type="button" onClick={() => setSearch('')} aria-label="Xóa nội dung tìm kiếm" className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"><X size={16}/></button>}</span>
        </label><label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Khóa
          <select aria-label="Lọc theo khóa" disabled={!sourceLoaded.students} value={cohortFilter} onChange={event => setCohortFilter(event.target.value)} className={educationInputClass}><option value="ALL">Tất cả khóa</option>{[...new Set(targets.map(target => target.student.cohort?.code).filter((code): code is string => Boolean(code)))].sort((a, b) => a.localeCompare(b, 'vi')).map(code => <option key={code} value={code}>{code}</option>)}</select>
        </label><label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Lọc theo kết quả
          <select aria-label="Lọc kết quả OJT" disabled={!sourceLoaded.students} value={filter} onChange={e => setFilter(e.target.value)} className={educationInputClass}><option value="ALL">Tất cả</option><option value="ELIGIBLE" disabled={!sourceLoaded.results}>Đủ điều kiện</option><option value="NOT_ELIGIBLE" disabled={!sourceLoaded.results}>Chưa đủ điều kiện</option><option value="PENDING" disabled={!sourceLoaded.results}>Chưa xét</option><option value="STALE" disabled={!sourceLoaded.results}>Cần xét lại</option></select>
        </label></div>
        {(search || filter !== 'ALL' || cohortFilter !== 'ALL') && <div className="flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 max-w-full break-words text-xs text-slate-500">Đang lọc {search && <>theo “{search}”</>}{(search && (filter !== 'ALL' || cohortFilter !== 'ALL')) && ' · '}{cohortFilter !== 'ALL' && `Khóa ${cohortFilter}`}{cohortFilter !== 'ALL' && filter !== 'ALL' && ' · '}{filter !== 'ALL' && ojtDisplayStatusLabels[filter as keyof typeof ojtDisplayStatusLabels]}</p><button type="button" onClick={() => { setSearch(''); setFilter('ALL'); setCohortFilter('ALL'); }} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}><FilterX size={14}/>Xóa bộ lọc</button></div>}
      </div></div>
      {visible.length > 0 && <div role="region" className={educationTableScrollClass} tabIndex={0} aria-label="Bảng kết quả xét điều kiện OJT"><table className={`${educationTableClass} min-w-[1360px] table-fixed`}><colgroup><col className="w-16"/><col className="w-36"/><col className="w-48"/><col className="w-20"/><col className="w-64"/><col className="w-28"/><col className="w-40"/><col/><col className="w-24"/></colgroup><thead className={`${educationTableHeadClass} sticky top-0`}><tr><th scope="col" className={`${educationTableHeaderCellClass} whitespace-nowrap text-center`}>STT</th>{([
        ['Mã số sinh viên', 'studentCode'], ['Họ và tên', 'fullName'], ['Khóa', 'cohort'], ['Chương trình', 'program'], ['Tín chỉ xét', 'credits'], ['Kết quả', 'status'], ['Lý do', 'reason'],
      ] as const).map(([label, key]) => <th key={key} scope="col" aria-sort={sortKey === key ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'} className={`${educationTableHeaderCellClass} ${key === 'reason' ? '' : 'whitespace-nowrap'}`}><button type="button" onClick={() => sortBy(key)} className={educationTableSortClass}>{label}{sortKey === key ? sortDirection === 'asc' ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" /> : <ArrowUpDown size={13} className="text-slate-400" aria-hidden="true" />}</button></th>)}<th scope="col" className={`${educationTableHeaderCellClass} whitespace-nowrap text-center`}>Chi tiết</th></tr></thead><tbody>{sortedVisible.slice(pageStart, pageEnd).map((t, index) => {
        const r = results[t.student.id];
        const currentCredits = r?.earnedCredits ?? academicCredits[t.student.id];
        const requiredCredits = t.student.program?.eligibilityCredits ?? r?.rule?.minCredits;
        const nearCreditThreshold = currentCredits != null && requiredCredits != null && requiredCredits - currentCredits >= 1 && requiredCredits - currentCredits <= 3;
        const displayStatus = statusByStudent[t.student.id];
        const statusLabel = ojtDisplayStatusLabels[displayStatus];
        return <tr key={t.student.id} className={`${educationTableRowClass} ${nearCreditThreshold ? '!bg-amber-50/60 focus-within:!bg-amber-50' : ''}`}>
          <td className={`${educationTableCellClass} whitespace-nowrap text-center text-xs tabular-nums text-slate-400`}>{String(pageStart + index + 1).padStart(2, '0')}</td>
          <td className={`${educationTableCellClass} whitespace-nowrap font-semibold text-slate-700`}>{t.student.studentCode}</td>
          <td className={`${educationTableCellClass} break-words font-medium text-slate-800`}>{t.student.fullName}</td>
          <td className={`${educationTableCellClass} whitespace-nowrap`}><span className={educationTableCodeClass}>{t.student.cohort?.code ?? '—'}</span></td>
          <td className={`${educationTableCellClass} whitespace-nowrap`}><span className={`${educationTableCodeClass} whitespace-nowrap`}>{t.student.program?.code ?? '—'}</span></td>
          <td className={`${educationTableCellClass} whitespace-nowrap tabular-nums`} title={nearCreditThreshold ? 'Còn thiếu từ 1 đến 3 tín chỉ so với ngưỡng' : undefined}><span className={`font-bold ${nearCreditThreshold ? 'text-amber-800' : 'text-slate-800'}`}>{currentCredits ?? '—'}</span>{requiredCredits != null && <span className={`mt-0.5 block text-xs ${nearCreditThreshold ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>/ {requiredCredits} tín chỉ</span>}</td>
          <td className={educationTableCellClass}><span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${sourceLoaded.results && displayStatus === 'ELIGIBLE' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : sourceLoaded.results && displayStatus === 'NOT_ELIGIBLE' ? 'border-rose-100 bg-rose-50 text-rose-700' : sourceLoaded.results && displayStatus === 'ERROR' ? 'border-red-100 bg-red-50 text-red-700' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>{sourceLoaded.results ? statusLabel : 'Chưa tải kết quả'}</span></td>
          <td className={`${educationTableCellClass} whitespace-normal break-words text-xs text-slate-600`}>{sourceLoaded.results ? educationOjtReason(r, failures[t.student.id], t.reason) : 'Chưa tải được kết quả xét.'}{savedResults[t.student.id] && <span className="mt-1 block text-xs font-medium text-emerald-700">Đã lưu kết quả</span>}</td>
          <td className={`${educationTableCellClass} text-center`}><button type="button" title="Xem chi tiết" aria-label={`Xem chi tiết ${t.student.studentCode}`} onClick={() => setDetailStudentId(t.student.id)} className={educationTableActionClass}><Eye size={18} aria-hidden="true" /></button></td>
        </tr>;
      })}</tbody></table></div>}
      {!visible.length && (loading ? <LoadingState title="Đang tải danh sách…" /> : !sourceLoaded.students ? <ErrorNotice message="Chưa tải được danh sách sinh viên." className="m-4 sm:m-5 xl:m-6" /> : <EmptyState title="Không có sinh viên phù hợp" description="Thử đổi từ khóa hoặc trạng thái lọc." icon={<FilterX size={22} />} />)}
      <EducationPagination page={currentPage} totalPages={pages} onPageChange={setPage} disabled={!sourceLoaded.students} total={visible.length} pageSize={OJT_ELIGIBILITY_PAGE_SIZE} itemLabel="sinh viên" summary={sourceLoaded.students ? undefined : 'Chưa tải được danh sách sinh viên'} ariaLabel="Phân trang kết quả xét điều kiện OJT" />
    </section>
    <p className="text-sm text-slate-500">Tra cứu tiếp tại <Link to="/education/student-status" className="text-orange-700 underline">Trạng thái sinh viên</Link>.</p>
    {detailTarget && <EducationDialogPortal><div className={educationDialogBackdropClass} onMouseDown={event => { if (event.target === event.currentTarget) setDetailStudentId(null); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="ojt-detail-title" className={`${educationDialogPanelClass} max-w-3xl`}>
        <header className={educationDialogHeaderClass}>
          <div className="min-w-0"><h2 id="ojt-detail-title" className={educationDialogTitleClass}>Chi tiết sinh viên</h2><p className="mt-1 break-words text-sm leading-5 text-slate-500">{detailTarget.student.fullName} ({detailTarget.student.studentCode})</p><p className="mt-1 text-xs text-slate-500">Xét OJT tại Phòng Đào tạo</p></div>
          <button type="button" aria-label="Đóng chi tiết" onClick={() => setDetailStudentId(null)} className={educationDialogCloseClass}><X size={19} /></button>
        </header>
        <div className={`${educationDialogBodyClass} space-y-5`}>
          <section className={educationFormSectionClass}>
            <h3 className="text-sm font-bold text-slate-900">Thông tin sinh viên</h3>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              {[["Kỳ thực tế", detailTarget.student.actualSemester == null ? "Chưa xác định" : `Kỳ ${detailTarget.student.actualSemester}`], ["Mã sinh viên", detailTarget.student.studentCode], ["Họ và tên", detailTarget.student.fullName], ["Khóa / Nhóm", `${detailTarget.student.cohort?.code ?? 'Chưa xác nhận'} / ${detailTarget.student.groupCode ?? '—'}`], ["Mã chương trình", detailTarget.student.program?.code ?? '—'], ["Kỳ chương trình hiện tại", detailTarget.student.currentSemester == null ? 'Chưa xác nhận' : `Kỳ ${detailTarget.student.currentSemester}`]].map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-slate-200/70 bg-white px-3.5 py-3"><dt className={educationLabelClass}>{label}</dt><dd className="mt-1.5 break-words text-sm font-semibold leading-5 text-slate-800">{value}</dd></div>)}
            </dl>
          </section>
          <section className={educationFormSectionClass}>
            <h3 className="text-sm font-bold text-slate-900">Thông tin học tập</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(() => { const current = detailResult?.earnedCredits ?? academicCredits[detailTarget.student.id]; const required = detailTarget.student.program?.eligibilityCredits ?? detailResult?.rule?.minCredits; const gap = current != null && required != null ? required - current : null; const near = gap != null && gap >= 1 && gap <= 3; return <div className={`min-w-0 rounded-xl border p-4 ${near ? 'border-amber-200 bg-amber-50' : 'border-orange-100 bg-orange-50/70'}`}><p className={educationLabelClass}>Tín chỉ dùng để xét</p><p className={`mt-1 text-2xl font-bold tabular-nums ${near ? 'text-amber-800' : 'text-orange-700'}`}>{current ?? '—'} <span className="text-sm font-semibold">tín chỉ</span></p><p className={`mt-1 text-xs ${near ? 'text-amber-700' : 'text-slate-500'}`}>{near ? `Còn thiếu ${gap} tín chỉ` : 'Đã loại trừ nhóm không tính'}</p></div>; })()}
              <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-4"><p className={educationLabelClass}>Ngưỡng áp dụng</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">{detailTarget.student.program?.eligibilityCredits ?? detailResult?.rule?.minCredits ?? '—'} <span className="text-sm font-semibold">tín chỉ</span></p><p className={`${educationFormHintClass} mt-1 break-words`}>{detailTarget.student.program?.eligibilityCredits != null ? `Theo khung ${detailTarget.student.program.code ?? 'chương trình'}` : detailResult?.rule ? `Theo kết quả xét đã lưu (phiên bản ${detailResult.rule.version})` : 'Chưa cấu hình tín chỉ cho khung chương trình'}</p></div>
            </div>
          </section>
          <section className={educationFormSectionClass}>
            <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-bold text-slate-900">Kết quả xét hiện hành</h3><span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusByStudent[detailTarget.student.id] === 'ELIGIBLE' ? 'bg-emerald-100 text-emerald-800' : statusByStudent[detailTarget.student.id] === 'NOT_ELIGIBLE' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>{!sourceLoaded.results ? 'Chưa tải kết quả' : ojtDisplayStatusLabels[statusByStudent[detailTarget.student.id]]}</span></div>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white px-3.5 py-3"><dt className={educationLabelClass}>Kết quả đã lưu</dt><dd className="mt-1.5 break-words text-sm font-semibold leading-5 text-slate-800">{!sourceLoaded.results ? 'Chưa tải được kết quả' : detailSaved ? ojtDisplayStatusLabels[detailSaved.isStale ? 'STALE' : detailSaved.status] : 'Chưa xét'}</dd></div>
              <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white px-3.5 py-3"><dt className={educationLabelClass}>Tình trạng lưu</dt><dd className="mt-1.5 break-words text-sm font-semibold leading-5 text-slate-800">{detailSaved ? 'Đã lưu kết quả' : 'Chưa có kết quả đã lưu'}</dd></div>
              <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white px-3.5 py-3 sm:col-span-2"><dt className={educationLabelClass}>Lý do chi tiết</dt><dd className="mt-1.5 break-words text-sm leading-6 text-slate-800">{educationOjtReason(detailResult, failures[detailTarget.student.id], detailTarget.reason)}</dd></div>
              <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white px-3.5 py-3 sm:col-span-2"><dt className={educationLabelClass}>Thời gian xét</dt><dd className="mt-1.5 break-words text-sm font-semibold leading-5 text-slate-800">{detailResult?.checkedAt ? new Date(detailResult.checkedAt).toLocaleString('vi-VN') : 'Chưa có dữ liệu xác nhận'}</dd></div>
            </dl>
          </section>
        </div>
        <footer className={educationDialogFooterClass}><button type="button" onClick={() => setDetailStudentId(null)} className={educationSecondaryButtonClass}>Đóng</button></footer>
      </div>
    </div></EducationDialogPortal>}
  </div>;
};
export default EducationOjtConditions;
