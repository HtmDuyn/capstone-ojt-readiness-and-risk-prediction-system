import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Eye, GraduationCap, Loader2, RefreshCw, Search, Users, X } from 'lucide-react';
import type { StudentProgress } from '@/types/education/studentProgress.types';
import { EducationStatCard } from './EducationStatCard';
import { educationFilterClass, educationInputClass, educationPanelClass, educationPanelBodyClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from './EducationWorkspaceUi';
import { EducationPagination } from './EducationPagination';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableSortClass, educationTableActionClass, educationTableCodeClass } from './EducationTableUi';
import { EducationNotice, EmptyState, ErrorNotice, LoadingState } from './EducationUi';

const initialFilters = { search: '', cohort: '', eligibility: '' };
type Filters = typeof initialFilters;
type FilterKey = keyof Filters;
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
const filterLabels: Record<FilterKey, string> = { search: 'Từ khóa', cohort: 'Khóa', eligibility: 'Kết quả xét OJT' };
type SortKey = 'name' | 'code' | 'curriculum' | 'gpa' | 'credits' | 'failed' | 'eligibility';
type SortSelection = { key: SortKey; direction: 'asc' | 'desc' };
const sortableColumns: { title: string; key?: SortKey }[] = [
  { title: 'STT' },
  { title: 'Sinh viên', key: 'name' },
  { title: 'Mã sinh viên', key: 'code' },
  { title: 'Mã khung chương trình', key: 'curriculum' },
  { title: 'GPA', key: 'gpa' },
  { title: 'Tín chỉ tích lũy', key: 'credits' },
  { title: 'Môn chưa đạt', key: 'failed' },
  { title: 'Điều kiện OJT', key: 'eligibility' },
  { title: 'OJT' },
  { title: 'Thao tác' },
];
const eligibilityOrder: Record<StudentProgress['eligibilityStatus'], number> = {
  'Đủ điều kiện': 0,
  'Chưa đủ điều kiện': 1,
  'Cần xét lại': 2,
  'Chưa đủ dữ liệu': 3,
  'Chưa có kết quả': 4,
};

export function StudentProgressList({ students, loading, error, warning, onSelect, onReload, onLoadGpa }: {
  students: StudentProgress[]; loading: boolean; error: string | null; warning: string | null;
  onSelect: (student: StudentProgress) => void; onReload: () => void;
  onLoadGpa: (studentIds: string[]) => void;
}) {
  const [filters, setFilters] = React.useState<Filters>(initialFilters);
  const [sort, setSort] = React.useState<SortSelection | null>(null);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const change = (key: FilterKey, value: string) => setFilters(previous => ({ ...previous, [key]: value }));
  const changeSort = (key: SortKey) => setSort(previous => {
    if (previous?.key !== key) return { key, direction: 'asc' };
    return previous.direction === 'asc' ? { key, direction: 'desc' } : null;
  });
  const cohorts = React.useMemo(() => [...new Set(students.map(student => student.cohort?.trim()).filter((cohort): cohort is string => Boolean(cohort && cohort !== '—')))]
    .sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })), [students]);
  const filtered = React.useMemo(() => {
    const keywords = normalize(filters.search).split(/\s+/).filter(Boolean);
    const result = students.filter(s => {
      const haystack = normalize(`${s.studentCode} ${s.fullName}`);
      return keywords.every(word => haystack.includes(word))
        && (!filters.cohort || s.cohort?.trim() === filters.cohort)
        && (!filters.eligibility || s.eligibilityStatus === filters.eligibility);
    });
    return result.sort((a, b) => {
      const byCode = a.studentCode.localeCompare(b.studentCode, 'vi', { numeric: true });
      if (!sort) return byCode;
      let left: string | number | null;
      let right: string | number | null;
      switch (sort.key) {
        case 'name': left = a.fullName; right = b.fullName; break;
        case 'code': left = a.studentCode; right = b.studentCode; break;
        case 'curriculum': left = a.curriculumCode; right = b.curriculumCode; break;
        case 'gpa': left = a.gpa; right = b.gpa; break;
        case 'credits': left = a.completedCredits; right = b.completedCredits; break;
        case 'failed':
          left = a.detailsLoaded ? a.subjects.filter(subject => subject.status === 'Not Passed').length : a.unpassedCourseCount ?? null;
          right = b.detailsLoaded ? b.subjects.filter(subject => subject.status === 'Not Passed').length : b.unpassedCourseCount ?? null;
          break;
        case 'eligibility':
          left = eligibilityOrder[a.eligibilityStatus];
          right = eligibilityOrder[b.eligibilityStatus];
          break;
      }
      const leftMissing = left === null || left === '' || left === '—';
      const rightMissing = right === null || right === '' || right === '—';
      if (leftMissing || rightMissing) return leftMissing === rightMissing ? byCode : leftMissing ? 1 : -1;
      const comparison = typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left).localeCompare(String(right), 'vi', { numeric: true });
      return (sort.direction === 'asc' ? comparison : -comparison) || byCode;
    });
  }, [students, filters, sort]);
  React.useEffect(() => { setPage(1); }, [filters, sort, pageSize]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  React.useEffect(() => {
    if (loading || error) return;
    // Load the active page; sorting by GPA loads all filtered rows so ordering is accurate.
    const rows = sort?.key === 'gpa' ? filtered : visible;
    const ids = rows.filter(student => !student.gpaLoaded && !student.gpaLoading && !student.gpaLoadFailed && !student.detailsLoaded).map(student => student.id);
    if (ids.length) onLoadGpa(ids);
  }, [visible, filtered, loading, error, sort, onLoadGpa]);
  const active = (Object.entries(filters) as [FilterKey, string][]).filter(([, value]) => value.trim());
  const select = (key: FilterKey, title: string, options: { value: string; label: string }[]) => <label className="block min-w-0 space-y-2 text-xs font-semibold text-slate-600">
    <span className="block">{title}</span>
    <select aria-label={title} value={filters[key]} onChange={e => change(key, e.target.value)} disabled={loading}
      className={educationInputClass}>
      <option value="">Tất cả</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
  const options = (values: string[]) => values.map(value => ({ value, label: value }));
  const summaries = [
    { label: 'Sinh viên trong bộ lọc', value: filtered.length, tone: 'orange', icon: Users },
    { label: 'Đã xét có môn chưa đạt', value: filtered.filter(s => (s.unpassedCourseCount ?? 0) > 0).length, tone: 'rose', icon: GraduationCap },
    { label: 'Đủ điều kiện OJT', value: filtered.filter(s => s.eligibilityStatus === 'Đủ điều kiện').length, tone: 'emerald', icon: GraduationCap },
    { label: 'Chưa có kết quả OJT', value: filtered.filter(s => s.eligibilityStatus === 'Chưa có kết quả').length, tone: 'slate', icon: GraduationCap },
  ] as const;
  return <div className="min-w-0 space-y-5">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{summaries.map(({ label, value, tone, icon: Icon }) => <EducationStatCard key={label} label={label} value={loading || error ? '—' : value} tone={tone} icon={<Icon size={21} aria-hidden="true" />} />)}</div>
    <section aria-label="Danh sách tiến độ học tập" className={`${educationPanelClass} min-w-0 overflow-hidden`}>
      <div className={`${educationSectionHeaderClass} flex flex-wrap items-start justify-between gap-4`}>
        <div className="flex min-w-0 flex-1 items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><Users size={21} aria-hidden="true" /></span><div className="min-w-0 flex-1"><h2 className="break-words text-lg font-bold tracking-tight text-slate-900">Danh sách sinh viên <span className="ml-1 inline-flex max-w-full break-all rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 align-middle text-xs font-semibold text-slate-600">{loading ? '…' : filtered.length}</span></h2><p className="mt-1 break-words text-xs leading-5 text-slate-500">GPA được tải tự động cho danh sách đang xem; chọn sinh viên để tải tín chỉ và chi tiết môn học. Môn chưa đạt có dấu * là kết quả OJT đã lưu.</p></div></div>
        <button aria-label="Tải lại sinh viên" disabled={loading} onClick={onReload} className={`${educationSecondaryButtonClass} w-full shrink-0 sm:h-11 sm:w-11 sm:!px-0`}><RefreshCw size={17} className={loading ? 'animate-spin' : ''} /><span className="sm:sr-only">Tải lại sinh viên</span></button>
      </div>
      <div className={educationPanelBodyClass}><div aria-label="Bộ lọc sinh viên" className={`${educationFilterClass} space-y-3`}>
      <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,.65fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2 md:col-span-2 lg:col-span-1"><label htmlFor="student-progress-search" className="block text-xs font-semibold text-slate-600">Tìm kiếm sinh viên</label><div className="relative"><Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input id="student-progress-search" aria-label="Tìm theo mã sinh viên hoặc họ tên" value={filters.search} onChange={e => change('search', e.target.value)} placeholder="Mã sinh viên hoặc họ tên..." className={`${educationInputClass} !pl-11 !pr-11`} />
          {filters.search && <button aria-label="Xóa từ khóa" onClick={() => change('search', '')} className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-r-xl text-slate-400 hover:text-slate-700"><X size={16} /></button>}
      </div></div>
      <div className="min-w-0">
        {select('cohort', 'Khóa', options(cohorts))}
      </div>
      <div className="min-w-0">
        {select('eligibility', 'Kết quả xét OJT', options(['Đủ điều kiện', 'Chưa đủ điều kiện', 'Cần xét lại']))}
      </div>
      </div>
      {active.length > 0 && <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">{active.map(([key, value]) => <button key={key} onClick={() => change(key, '')} aria-label={`Bỏ lọc ${filterLabels[key]}`} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-orange-100 bg-orange-50 px-3 py-2 text-xs text-orange-800"><span className="min-w-0 text-left [overflow-wrap:anywhere]">{filterLabels[key]}: {value}</span><X size={13} className="shrink-0" /></button>)}</div>}
      <div className="flex justify-end">
        <button onClick={() => setFilters(initialFilters)} disabled={!active.length} className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-3 text-sm font-medium text-orange-700 hover:bg-orange-50 disabled:text-slate-400 disabled:no-underline sm:w-auto">Xóa bộ lọc{active.length ? ` (${active.length})` : ''}</button>
      </div>
      </div>
      </div>
      {warning && <EducationNotice tone="warning" role="status" className="mx-4 mb-4 sm:mx-5 sm:mb-5 xl:mx-6 xl:mb-6">{warning}</EducationNotice>}
      {filtered.some(student => student.gpaLoadFailed) && <EducationNotice tone="warning" role="status" className="mx-4 mb-4 sm:mx-5 sm:mb-5 xl:mx-6 xl:mb-6" action={<button type="button" onClick={onReload} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>Thử tải lại</button>}>Chưa tải được GPA của một số sinh viên.</EducationNotice>}
      <div role="region" aria-label="Bảng tiến độ học tập của sinh viên" tabIndex={0} className={`${educationTableScrollClass} border-t border-slate-100`}><table className={`${educationTableClass} min-w-[1360px] table-fixed`}>
        <colgroup>
          <col className="w-[60px]" /><col className="w-[180px]" /><col className="w-[130px]" />
          <col className="w-[220px]" /><col className="w-[120px]" /><col className="w-[150px]" />
          <col className="w-[150px]" /><col className="w-[170px]" /><col className="w-[100px]" /><col className="w-[80px]" />
        </colgroup>
        <thead className={educationTableHeadClass}><tr>{sortableColumns.map(({ title, key }) => <th key={title} scope="col"
          aria-sort={key && sort?.key === key ? sort.direction === 'asc' ? 'ascending' : 'descending' : undefined}
          aria-label={key ? `Sắp xếp theo ${title}` : undefined}
          tabIndex={key ? 0 : undefined}
          onClick={key ? () => changeSort(key) : undefined}
          onKeyDown={key ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); changeSort(key); } } : undefined}
          className={`${educationTableHeaderCellClass} whitespace-nowrap ${title === 'STT' || title === 'Thao tác' || title === 'GPA' ? 'text-center' : ''} ${key ? 'cursor-pointer select-none transition-colors hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-500' : ''}`}
        ><span className={`${key ? educationTableSortClass : 'inline-flex min-h-6 items-center'} ${title === 'GPA' ? 'w-full justify-center' : ''}`}>{title}{key && (sort?.key === key
          ? sort.direction === 'asc' ? <ArrowUp size={14} aria-hidden="true" className="text-orange-600" /> : <ArrowDown size={14} aria-hidden="true" className="text-orange-600" />
          : <ArrowUpDown size={14} aria-hidden="true" className="text-slate-400" />)}</span></th>)}</tr></thead>
        <tbody>
      {!loading && !error && visible.map((student, index) => {
            const complete = student.completedCredits;
            const total = student.totalCredits;
            const failed = student.subjects.filter(s => s.status === 'Not Passed').length;
            const statusStyle = student.eligibilityStatus === 'Đủ điều kiện' ? 'bg-emerald-50 text-emerald-700' : student.eligibilityStatus === 'Chưa đủ điều kiện' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600';
            return <tr key={student.id} className={educationTableRowClass}>
              <td className={`${educationTableCellClass} w-[60px] text-center tabular-nums`}>{start + index + 1}</td>
              <td className={`${educationTableCellClass} min-w-44 align-middle`}><button onClick={() => onSelect(student)} className={`${educationTableSortClass} max-w-full font-semibold text-slate-800 [overflow-wrap:anywhere]`}>{student.fullName}</button></td>
              <td className={`${educationTableCellClass} w-[125px] align-middle`}><span className={`${educationTableCodeClass} max-w-full break-all`}>{student.studentCode}</span>{student.dataWarning && <p className="mt-1 break-words text-xs text-amber-700" title={student.dataWarning}>Hồ sơ cần kiểm tra</p>}</td>
              <td className={`${educationTableCellClass} min-w-52 max-w-64 break-words`}><span className={`${educationTableCodeClass} max-w-full break-all`}>{student.curriculumCode}</span></td>
              <td className={`${educationTableCellClass} whitespace-nowrap text-center font-semibold tabular-nums text-slate-800`}>{student.gpaLoading ? <span role="status" aria-label="Đang tải GPA" className="inline-flex items-center justify-center text-orange-600"><Loader2 size={16} aria-hidden="true" className="motion-safe:animate-spin" /></span> : student.gpa === null ? '—' : `${student.gpa.toFixed(2)}${student.gpaScale ? ` / ${student.gpaScale}` : ''}`}</td>
              <td className={`${educationTableCellClass} min-w-40 align-middle`}><span className="font-semibold text-slate-800">{complete ?? '—'}</span><span className="text-sm text-slate-500"> / {total ?? '—'}</span></td>
              <td className={educationTableCellClass}>{student.detailsLoaded ? <span className={failed ? 'font-semibold text-rose-600' : 'text-slate-500'}>{failed} môn</span> : student.unpassedCourseCount !== null && student.unpassedCourseCount !== undefined ? <span className={student.unpassedCourseCount ? 'font-semibold text-rose-600' : 'text-slate-500'}>{student.unpassedCourseCount} môn*</span> : <span className="text-slate-400">—</span>}</td>
              <td className={educationTableCellClass}>{student.latestOjt202Status === 'PASSED' ? <span className="block text-xs italic leading-relaxed text-slate-600">Sinh viên đủ điều kiện không xét lại điều kiện</span> : <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${statusStyle}`}>{student.eligibilityStatus}</span>}</td>
              <td className={educationTableCellClass}><span className={`text-xs font-semibold ${student.latestOjt202Status === 'PASSED' ? 'text-emerald-700' : student.latestOjt202Status === 'FAILED' ? 'text-rose-700' : 'text-slate-400'}`}>{student.latestOjt202Status === 'PASSED' ? 'PASSED' : student.latestOjt202Status === 'FAILED' ? 'FAILED' : '-'}</span></td>
              <td className={`${educationTableCellClass} w-20 text-center`}><button aria-label={`Xem chi tiết ${student.studentCode}`} title="Xem chi tiết" onClick={() => onSelect(student)} className={educationTableActionClass}><Eye size={18} aria-hidden="true" /></button></td>
            </tr>;
          })}
        </tbody>
      </table></div>
      {loading ? <LoadingState title="Đang tải danh sách sinh viên…" /> : error ? <div className={educationPanelBodyClass}><ErrorNotice title="Không tải được danh sách sinh viên" message={error} action={<button type="button" onClick={onReload} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>Thử tải lại</button>} /></div> : !visible.length ? <EmptyState title={students.length ? 'Không có sinh viên khớp bộ lọc' : 'Chưa có sinh viên trong hệ thống'} description={students.length ? 'Thử đổi từ khóa hoặc mở rộng phạm vi tìm kiếm.' : 'Sinh viên sẽ xuất hiện sau khi được thêm hoặc import thành công.'} icon={<Users size={22} />} action={active.length > 0 ? <button type="button" onClick={() => setFilters(initialFilters)} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>Xóa tất cả bộ lọc</button> : undefined} /> : null}
      <EducationPagination page={currentPage} totalPages={pages} onPageChange={setPage} disabled={loading} total={filtered.length} pageSize={pageSize} itemLabel="sinh viên" summary={loading ? 'Đang tải...' : undefined} pageSizeOptions={[20, 50, 100]} onPageSizeChange={setPageSize} pageSizeAriaLabel="Số sinh viên mỗi trang" ariaLabel="Phân trang tiến độ học tập sinh viên" />
    </section>
  </div>;
}
