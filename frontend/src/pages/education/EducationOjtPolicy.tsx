import React from 'react';
import { AlertCircle, BookOpenCheck, GraduationCap, Layers3, RotateCcw, Search, X } from 'lucide-react';
import { PageBanner } from '@/components/common/PageBanner';
import { educationFilterClass, educationInputClass, educationPanelClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/components/education/EducationWorkspaceUi';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableCodeClass } from '@/components/education/EducationTableUi';
import { EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';
import { EducationStatCard } from '@/components/education/EducationStatCard';
import { getAllItems } from '@/services/educationService';
import type { CurriculumSummary, Major } from '@/types/education/curriculum.types';
import type { Cohort } from '@/types/education/reporting.types';

const cohortsFor = (program: CurriculumSummary) => program.cohortCodes ?? [];
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

export default function EducationOjtPolicy() {
  const [programs, setPrograms] = React.useState<CurriculumSummary[]>([]);
  const [majors, setMajors] = React.useState<Major[]>([]);
  const [cohortOptions, setCohortOptions] = React.useState<Cohort[]>([]);
  const [majorId, setMajorId] = React.useState('');
  const [year, setYear] = React.useState('');
  const [cohort, setCohort] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getAllItems<Major>('/majors', {}, controller.signal),
      getAllItems<CurriculumSummary>('/curricula', {}, controller.signal),
      getAllItems<Cohort>('/cohorts', {}, controller.signal),
    ]).then(([majorRows, programRows, cohorts]) => {
      if (controller.signal.aborted) return;
      setMajors(majorRows);
      setPrograms(programRows);
      setCohortOptions(cohorts.filter(item => /^K\d{2}$/i.test(item.cohortCode)));
      setError('');
    }).catch(loadError => {
      if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : 'Không tải được danh sách khung chương trình.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const years = [...new Set(programs.map(program => program.effectiveYear).filter((value): value is number => value != null))].sort((a, b) => b - a);
  const filteredPrograms = programs.filter(program =>
    (!majorId || String(program.majorId) === majorId)
    && (!year || String(program.effectiveYear ?? '') === year)
    && (!cohort || cohortsFor(program).includes(cohort)),
  ).filter(program => !search || normalize(`${program.code} ${program.name} ${program.majorName}`).includes(normalize(search))
  ).sort((a, b) => a.code.localeCompare(b.code, 'vi'));
  const configuredCount = programs.filter(program => program.eligibilityCredits != null).length;
  const hasFilters = Boolean(search || majorId || year || cohort);
  const clearFilters = () => { setSearch(''); setMajorId(''); setYear(''); setCohort(''); };

  return <div className="space-y-5">
    <PageBanner variant="education" title="Ngưỡng tín chỉ xét điều kiện OJT" description="Tra cứu mức tín chỉ tối thiểu theo khung chương trình, chuyên ngành và khóa." badge="Phòng Đào tạo" />

    <section className="grid gap-4 md:grid-cols-3">
      <EducationStatCard label="Tổng khung chương trình" value={loading ? '—' : programs.length} icon={<Layers3 size={21}/>} tone="blue" />
      <EducationStatCard label="Đã có ngưỡng tín chỉ" value={loading ? '—' : configuredCount} icon={<BookOpenCheck size={21}/>} tone="emerald" />
      <EducationStatCard label="Chưa có ngưỡng tín chỉ" value={loading ? '—' : programs.length - configuredCount} icon={<AlertCircle size={21}/>} tone="amber" />
    </section>

    <section className={educationPanelClass}>
      <div className={educationSectionHeaderClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600"><GraduationCap size={20}/></span><div><h2 className="font-bold text-slate-900">Danh sách khung chương trình</h2><p className="mt-1 text-sm text-slate-500">Ngưỡng tín chỉ được lấy từ cấu hình xét OJT của từng khung.</p></div></div>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-600">{loading ? 'Đang tải…' : `${filteredPrograms.length} / ${programs.length} khung`}</span>
        </div>
      </div>

      <div className={`${educationFilterClass} m-4 space-y-4 sm:m-5 xl:m-6`}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
          <label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Tìm kiếm
            <span className="relative"><Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true"/><input aria-label="Tìm khung chương trình" value={search} onChange={event => setSearch(event.target.value)} placeholder="Mã khung, tên chương trình…" className={`${educationInputClass} pl-10 pr-11 font-normal`}/>{search && <button type="button" onClick={() => setSearch('')} aria-label="Xóa tìm kiếm" className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"><X size={16}/></button>}</span>
          </label>
          <label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Chuyên ngành
            <select aria-label="Lọc theo chuyên ngành" value={majorId} onChange={event => setMajorId(event.target.value)} className={educationInputClass}><option value="">Tất cả chuyên ngành</option>{majors.map(major => <option key={major.id} value={major.id}>{major.name}</option>)}</select>
          </label>
          <label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Năm chương trình
            <select aria-label="Lọc theo năm chương trình" value={year} onChange={event => setYear(event.target.value)} disabled={!years.length} className={educationInputClass}><option value="">{years.length ? 'Tất cả năm' : 'Chưa có năm áp dụng'}</option>{years.map(value => <option key={value} value={value}>{value}</option>)}</select>
          </label>
          <label className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Khóa
            <select aria-label="Lọc theo khóa" value={cohort} onChange={event => setCohort(event.target.value)} className={educationInputClass}><option value="">Tất cả khóa</option>{cohortOptions.map(item => <option key={item.id} value={item.cohortCode}>{item.cohortCode}</option>)}</select>
          </label>
        </div>
        {hasFilters && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-500">Đang áp dụng bộ lọc tìm kiếm</p><button type="button" onClick={clearFilters} className={educationSecondaryButtonClass}><RotateCcw size={14}/>Xóa bộ lọc</button></div>}
      </div>

      {error && <ErrorNotice message={error} className="m-4 sm:m-5 xl:m-6" />}
      {loading && <LoadingState title="Đang tải danh sách khung chương trình…" />}
      {!loading && filteredPrograms.length > 0 && <div role="region" className={educationTableScrollClass} tabIndex={0} aria-label="Bảng ngưỡng tín chỉ theo khung chương trình">
        <table className={`${educationTableClass} min-w-[820px]`}>
          <thead className={educationTableHeadClass}><tr><th scope="col" className={`${educationTableHeaderCellClass} w-16 text-center`}>STT</th><th scope="col" className={educationTableHeaderCellClass}>Mã khung</th><th scope="col" className={`${educationTableHeaderCellClass} min-w-72`}>Khung chương trình</th><th scope="col" className={educationTableHeaderCellClass}>Chuyên ngành</th><th scope="col" className={educationTableHeaderCellClass}>Khóa áp dụng</th><th scope="col" className={`${educationTableHeaderCellClass} text-right`}>Ngưỡng tín chỉ</th></tr></thead>
          <tbody>
            {!loading && filteredPrograms.map((program, index) => {
              const cohorts = cohortsFor(program);
              return <tr key={program.id} className={educationTableRowClass}>
                <td className={`${educationTableCellClass} text-center font-medium tabular-nums text-slate-400`}>{String(index + 1).padStart(2, '0')}</td>
                <td className={`${educationTableCellClass} whitespace-nowrap`}><span className={educationTableCodeClass}>{program.code}</span></td>
                <td className={`${educationTableCellClass} font-medium text-slate-800`}>{program.name}</td>
                <td className={educationTableCellClass}>{program.majorName}</td>
                <td className={educationTableCellClass}><div className="flex flex-wrap gap-1.5">{cohorts.length ? cohorts.map(code => <span key={code} className={educationTableCodeClass}>{code}</span>) : <span className="text-xs text-slate-400">Chưa xác định</span>}</div></td>
                <td className={`${educationTableCellClass} text-right`}>{program.eligibilityCredits == null ? <span className="inline-flex rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">Chưa cấu hình</span> : <span className="inline-flex min-w-24 justify-center rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-1.5 font-bold tabular-nums text-emerald-800">{program.eligibilityCredits} tín chỉ</span>}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
      {!loading && !error && filteredPrograms.length === 0 && <EmptyState title="Không tìm thấy khung chương trình" description="Thử đổi từ khóa hoặc xóa một số bộ lọc." icon={<Search size={22} />} action={hasFilters ? <button type="button" onClick={clearFilters} className={educationSecondaryButtonClass}>Xóa bộ lọc</button> : undefined} />}
    </section>
  </div>;
}
