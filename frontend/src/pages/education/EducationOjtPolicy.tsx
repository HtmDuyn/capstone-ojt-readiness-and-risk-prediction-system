import React from 'react';
import { AlertCircle, BookOpenCheck, FilterX, GraduationCap, Layers3, RotateCcw, Search, X } from 'lucide-react';
import { PageBanner } from '@/components/common/PageBanner';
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

    <section className="grid gap-3 sm:grid-cols-3">
      <article className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><span className="grid size-11 place-items-center rounded-xl bg-blue-50 text-blue-700"><Layers3 size={21}/></span><div><p className="text-xs font-medium text-slate-500">Tổng khung chương trình</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{loading ? '—' : programs.length}</p></div></article>
      <article className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><span className="grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><BookOpenCheck size={21}/></span><div><p className="text-xs font-medium text-slate-500">Đã có ngưỡng tín chỉ </p><p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{loading ? '—' : configuredCount}</p></div></article>
      <article className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><span className="grid size-11 place-items-center rounded-xl bg-amber-50 text-amber-700"><AlertCircle size={21}/></span><div><p className="text-xs font-medium text-slate-500">Chưa có ngưỡng tín chỉ</p><p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{loading ? '—' : programs.length - configuredCount}</p></div></article>
    </section>

    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-orange-50/40 px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-700"><GraduationCap size={20}/></span><div><h2 className="font-bold text-slate-900">Danh sách khung chương trình</h2><p className="mt-1 text-sm text-slate-500">Ngưỡng tín chỉ được lấy từ cấu hình xét OJT của từng khung.</p></div></div>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-600">{loading ? 'Đang tải…' : `${filteredPrograms.length} / ${programs.length} khung`}</span>
        </div>
      </div>

      <div className="space-y-4 border-b border-slate-100 p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(150px,1fr))]">
          <label className="grid gap-1.5 text-xs font-semibold text-slate-600">Tìm kiếm
            <span className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400" aria-hidden="true"/><input aria-label="Tìm khung chương trình" value={search} onChange={event => setSearch(event.target.value)} placeholder="Mã khung, tên chương trình…" className="min-h-11 w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-9 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100"/>{search && <button type="button" onClick={() => setSearch('')} aria-label="Xóa tìm kiếm" className="absolute right-2.5 top-2.5 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={16}/></button>}</span>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-600">Chuyên ngành
            <select aria-label="Lọc theo chuyên ngành" value={majorId} onChange={event => setMajorId(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"><option value="">Tất cả chuyên ngành</option>{majors.map(major => <option key={major.id} value={major.id}>{major.name}</option>)}</select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-600">Năm chương trình
            <select aria-label="Lọc theo năm chương trình" value={year} onChange={event => setYear(event.target.value)} disabled={!years.length} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"><option value="">{years.length ? 'Tất cả năm' : 'Chưa có năm áp dụng'}</option>{years.map(value => <option key={value} value={value}>{value}</option>)}</select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-600">Khóa
            <select aria-label="Lọc theo khóa" value={cohort} onChange={event => setCohort(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"><option value="">Tất cả khóa</option>{cohortOptions.map(item => <option key={item.id} value={item.cohortCode}>{item.cohortCode}</option>)}</select>
          </label>
        </div>
        {hasFilters && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-500">Đang áp dụng bộ lọc tìm kiếm</p><button type="button" onClick={clearFilters} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"><RotateCcw size={14}/>Xóa bộ lọc</button></div>}
      </div>

      {error && <p role="alert" className="m-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/90 text-xs uppercase tracking-wide text-slate-500"><tr><th className="w-16 px-5 py-3.5 text-center font-semibold">STT</th><th className="px-4 py-3.5 font-semibold">Mã khung</th><th className="min-w-72 px-4 py-3.5 font-semibold">Khung chương trình</th><th className="px-4 py-3.5 font-semibold">Chuyên ngành</th><th className="px-4 py-3.5 font-semibold">Khóa áp dụng</th><th className="px-5 py-3.5 text-right font-semibold">Ngưỡng tín chỉ</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {loading && Array.from({length: 5}, (_, index) => <tr key={`loading-${index}`}><td colSpan={6} className="px-5 py-4"><span className="block h-4 animate-pulse rounded bg-slate-100"/></td></tr>)}
            {!loading && filteredPrograms.map((program, index) => {
              const cohorts = cohortsFor(program);
              return <tr key={program.id} className="transition-colors hover:bg-orange-50/40">
                <td className="px-5 py-4 text-center font-medium tabular-nums text-slate-400">{String(index + 1).padStart(2, '0')}</td>
                <td className="whitespace-nowrap px-4 py-4"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">{program.code}</span></td>
                <td className="px-4 py-4 font-medium leading-5 text-slate-800">{program.name}</td>
                <td className="px-4 py-4 text-slate-600">{program.majorName}</td>
                <td className="px-4 py-4"><div className="flex flex-wrap gap-1.5">{cohorts.length ? cohorts.map(code => <span key={code} className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{code}</span>) : <span className="text-xs text-slate-400">Chưa xác định</span>}</div></td>
                <td className="px-5 py-4 text-right">{program.eligibilityCredits == null ? <span className="inline-flex rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">Chưa cấu hình</span> : <span className="inline-flex min-w-24 justify-center rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-1.5 font-bold tabular-nums text-emerald-800">{program.eligibilityCredits} tín chỉ</span>}</td>
              </tr>;
            })}
            {!loading && !error && filteredPrograms.length === 0 && <tr><td colSpan={6} className="px-5 py-16 text-center"><span className="mx-auto grid size-11 place-items-center rounded-full bg-slate-100 text-slate-500"><Search size={19}/></span><p className="mt-3 font-semibold text-slate-800">Không tìm thấy khung chương trình</p><p className="mt-1 text-sm text-slate-500">Thử đổi từ khóa hoặc xóa một số bộ lọc.</p>{hasFilters && <button type="button" onClick={clearFilters} className="mt-3 text-sm font-semibold text-orange-700 hover:text-orange-800">Xóa bộ lọc</button>}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  </div>;
}
