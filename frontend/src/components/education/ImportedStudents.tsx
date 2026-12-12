import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown, Eye, Users, Search } from 'lucide-react';
import { useEducationImportedStudents } from '@/hooks/education/useEducationImportedStudents';
import type { AcademicCatalogs, ImportedStudent, StudentAcademicStatus } from '@/types/education/import.types';
import { STUDENT_STATUS_LABELS } from '@/utils/student/studentAcademicStatus';
import { EducationStudentDetailDialog } from '@/pages/education/EducationStudentDetail';
import { educationFilterClass, educationInputClass, educationPanelBodyClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/utils/education/educationWorkspaceUi';
import { EducationPagination } from './EducationPagination';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableSortClass, educationTableActionClass, educationTableCodeClass } from '@/utils/education/educationTableUi';
import { EmptyState, ErrorNotice, LoadingState } from './EducationUi';

const text = (value: unknown) => value === null || value === undefined || value === '' ? '—' : String(value);
const status = (value: string) => STUDENT_STATUS_LABELS[value as StudentAcademicStatus] ?? value;
type SortKey = 'student' | 'studentCode' | 'email' | 'phone' | 'cohort' | 'program' | 'status';
type Sort = { key: SortKey; direction: 'asc' | 'desc' } | null;
const columns: { key: SortKey; label: string }[] = [
  { key: 'student', label: 'Tên sinh viên' }, { key: 'studentCode', label: 'Mã số sinh viên' },
  { key: 'email', label: 'Email' }, { key: 'phone', label: 'SĐT' },
  { key: 'cohort', label: 'Khóa' }, { key: 'program', label: 'Mã khung chương trình' },
  { key: 'status', label: 'Trạng thái học vụ' },
];
const academicStatusOrder: Record<string, number> = { ACTIVE: 0, INACTIVE: 1, SUSPENDED: 2, GRADUATED: 3, DROPPED_OUT: 4 };
const sortValue = (row: ImportedStudent, key: SortKey): string | number | null => {
  switch (key) {
    case 'student': return row.fullName || null;
    case 'studentCode': return row.studentCode || null;
    case 'email': return row.email || null;
    case 'phone': return row.phone || null;
    case 'program': return row.program?.code || null;
    case 'cohort': return row.cohort?.code || null;
    case 'status': return academicStatusOrder[row.status] ?? null;
  }
};
const compareValues = (a: string | number | null, b: string | number | null) => {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'vi', { numeric: true });
};

export function ImportedStudents({ revision, catalogs }: { revision: number; catalogs: AcademicCatalogs | null }) {
  const [detailStudentId, setDetailStudentId] = useState<number | null>(null);
  const [sort, setSort] = useState<Sort>(() => {
    const params = new URLSearchParams(window.location.search);
    const key = params.get('sort');
    const direction = params.get('direction');
    return columns.some(column => column.key === key) && (direction === 'asc' || direction === 'desc')
      ? { key: key as SortKey, direction } : null;
  });
  const model = useEducationImportedStudents(revision, sort !== null);
  const navigate = useNavigate();
  const location = useLocation();
  const scrollRestored = useRef(false);
  const visibleRows = useMemo(() => {
    if (!model.data) return [];
    if (!sort) return model.data.items;
    const sorted = model.data.items.slice().sort((a, b) => {
      const first = sortValue(a, sort.key), second = sortValue(b, sort.key);
      const comparison = compareValues(first, second);
      return first === null || second === null ? comparison : sort.direction === 'asc' ? comparison : -comparison;
    });
    return sorted.slice((model.page - 1) * model.data.limit, model.page * model.data.limit);
  }, [model.data, model.page, sort]);
  const toggleSort = (key: SortKey) => setSort(current =>
    current?.key !== key ? { key, direction: 'asc' } : current.direction === 'asc' ? { key, direction: 'desc' } : null);
  useEffect(() => {
    const params = new URLSearchParams();
    Object.entries(model.filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    if (model.page > 1) params.set('page', String(model.page));
    if (sort) { params.set('sort', sort.key); params.set('direction', sort.direction); }
    if (new URLSearchParams(location.search).get('tab') === 'students') params.set('tab', 'students');
    const search = params.toString();
    if (search !== location.search.slice(1)) navigate({ pathname: location.pathname, search: search ? `?${search}` : '' }, { replace: true, state: location.state });
  }, [model.filters, model.page, sort, navigate, location.pathname, location.search, location.state]);
  useEffect(() => {
    const scrollY = (location.state as { restoreScrollY?: number } | null)?.restoreScrollY;
    if (model.data && !scrollRestored.current && typeof scrollY === 'number') {
      scrollRestored.current = true;
      requestAnimationFrame(() => window.scrollTo(0, scrollY));
    }
  }, [model.data, location.state]);
  return <section className="min-w-0">
    <div className={educationSectionHeaderClass}><div className="flex min-w-0 items-start gap-3"><span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border border-orange-100 bg-orange-50 text-orange-600"><Users size={21} /></span><div className="min-w-0 flex-1"><h2 className="break-words text-lg font-bold text-slate-900">Danh sách sinh viên trên hệ thống</h2><p className="mt-1 break-words text-sm leading-6 text-slate-500">Tra cứu hồ sơ sinh viên và kết quả học tập đã lưu trong hệ thống.</p></div></div></div>
    <div className={`${educationPanelBodyClass} space-y-5 xl:space-y-6`}>
    <div className={`${educationFilterClass} grid gap-4 sm:grid-cols-2 xl:grid-cols-3`}>
      <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600 sm:col-span-2 xl:col-span-3"><span>Tìm sinh viên</span><span className="relative block"><Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input aria-label="Tìm sinh viên đã import" value={model.filters.search} onChange={e => model.changeFilter('search', e.target.value)} placeholder="Tìm theo mã sinh viên, họ tên hoặc email" className={`${educationInputClass} pl-10 font-normal`} /></span></label>
      <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600"><span>Khung chương trình</span><select aria-label="Lọc chương trình đã import" className={educationInputClass} value={model.filters.programId} onChange={e => model.changeFilter('programId', e.target.value)}><option value="">Tất cả mã chương trình</option>{catalogs?.programs.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600"><span>Khóa sinh viên</span><select aria-label="Lọc khóa đã import" className={educationInputClass} value={model.filters.cohortId} onChange={e => model.changeFilter('cohortId', e.target.value)}><option value="">Tất cả khóa</option>{catalogs?.cohorts.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600 sm:col-span-2 xl:col-span-1"><span>Trạng thái học vụ</span><select aria-label="Lọc trạng thái sinh viên đã import" className={educationInputClass} value={model.filters.status} onChange={e => model.changeFilter('status', e.target.value)}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang học</option><option value="SUSPENDED">Bảo lưu</option><option value="DROPPED_OUT">Thôi học</option></select></label>
      <div className="flex flex-wrap justify-end gap-3 border-t border-orange-100/70 pt-4 sm:col-span-2 xl:col-span-3"><button onClick={model.clearFilters} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>Xóa bộ lọc</button></div>
    </div>
    {model.error && <ErrorNotice title="Không tải được danh sách sinh viên" message={model.error} action={<button type="button" onClick={model.reload} disabled={model.loading} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>Thử lại</button>} />}
    {model.loading && <LoadingState compact title="Đang tải dữ liệu đã import…" />}
    {model.data && <>
      <p className="text-sm leading-6 text-slate-600">Tổng {model.data.total} sinh viên phù hợp. Bấm xem hồ sơ để xem đủ thông tin và bảng điểm.</p>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200">
      <div role="region" aria-label="Bảng danh sách sinh viên đã nhập" tabIndex={0} className={educationTableScrollClass}>
        <table className={`${educationTableClass} min-w-[1380px]`}>
          <thead className={educationTableHeadClass}><tr>
            <th scope="col" className={`${educationTableHeaderCellClass} w-14 text-center`}>STT</th>
            {columns.map(({ key, label }) => <th key={key} scope="col" aria-sort={sort?.key === key ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'} className={`${educationTableHeaderCellClass} whitespace-nowrap`}><button type="button" onClick={() => toggleSort(key)} className={educationTableSortClass}>{label}{sort?.key === key ? sort.direction === 'asc' ? <ArrowUp size={14} aria-hidden="true" className="text-orange-600" /> : <ArrowDown size={14} aria-hidden="true" className="text-orange-600" /> : <ArrowUpDown size={14} aria-hidden="true" className="text-slate-400" />}</button></th>)}
            <th scope="col" className={`${educationTableHeaderCellClass} w-16 text-center`}>Thao tác</th>
          </tr></thead>
          <tbody>{visibleRows.map((row, index) => <tr key={row.id} className={`${educationTableRowClass} bg-white`}>
            <td className={`${educationTableCellClass} w-14 text-center tabular-nums`}>{(model.page - 1) * model.data!.limit + index + 1}</td>
            <td className={`${educationTableCellClass} max-w-48 font-semibold text-slate-800 [overflow-wrap:anywhere]`}>{text(row.fullName)}</td>
            <td className={educationTableCellClass}><span className={`${educationTableCodeClass} max-w-48 break-all`}>{text(row.studentCode)}</span></td>
            <td className={`${educationTableCellClass} max-w-56 break-all`} title={row.email}>{text(row.email)}</td>
            <td className={`${educationTableCellClass} whitespace-nowrap`}>{text(row.phone)}</td>
            <td className={`${educationTableCellClass} whitespace-nowrap`}>{text(row.cohort?.code)}</td>
            <td className={educationTableCellClass}><span className={`${educationTableCodeClass} max-w-64 break-all`}>{text(row.program?.code)}</span></td>
            <td className={`${educationTableCellClass} whitespace-nowrap`}>{status(row.status)}</td>
            <td className={`${educationTableCellClass} text-center`}><button type="button" title="Xem hồ sơ và bảng điểm" aria-label={`Xem hồ sơ và bảng điểm của ${row.studentCode}`} className={educationTableActionClass} onClick={() => setDetailStudentId(row.id)}><Eye size={18} aria-hidden="true" /></button></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!model.loading && !model.error && !model.data.items.length && <EmptyState title="Không tìm thấy sinh viên" description="Chưa có dữ liệu phù hợp với bộ lọc hiện tại." icon={<Users size={22} />} />}
      <EducationPagination page={model.page} totalPages={Math.max(1, Math.ceil(model.data.total / model.data.limit))} onPageChange={model.setPage} disabled={model.loading} total={model.data.total} pageSize={model.data.limit} itemLabel="sinh viên" ariaLabel="Phân trang sinh viên đã nhập" />
      </div>
      {detailStudentId !== null && <EducationStudentDetailDialog id={detailStudentId} onClose={() => setDetailStudentId(null)} />}
    </>}
    </div>
  </section>;
}
