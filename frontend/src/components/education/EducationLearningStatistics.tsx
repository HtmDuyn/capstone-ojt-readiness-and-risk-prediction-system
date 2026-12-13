import { ArrowUpRight, BookOpen, CalendarDays, Layers3, RefreshCw, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AcademicPeriod } from '@/types/education/dashboard.types';
import type { Major } from '@/types/education/curriculum.types';
import type { RetakeClassReport } from '@/types/education/reporting.types';
import { formatDate, formatNumber } from '@/utils/education/educationDashboard';
import { EmptyState, ErrorNotice } from './EducationUi';
import { EducationStatCard } from './EducationStatCard';
import { educationPanelBodyClass, educationFilterClass, educationInputClass, educationPanelClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/utils/education/educationWorkspaceUi';
import { educationTableCellClass, educationTableClass, educationTableCodeClass, educationTableHeaderCellClass, educationTableScrollClass } from '@/utils/education/educationTableUi';

interface Props {
  periods: AcademicPeriod[];
  period: AcademicPeriod | null;
  onPeriodChange: (id: string) => void;
  majors: Major[];
  selectedMajor: string;
  onMajorChange: (id: string) => void;
  majorsLoading: boolean;
  loading: boolean;
  error: string;
  data: RetakeClassReport | null;
  onRefresh: () => void;
}

export function EducationLearningStatistics({ periods, period, onPeriodChange, majors, selectedMajor, onMajorChange, majorsLoading, loading, error, data, onRefresh }: Props) {
  const cards = [
    { label: 'Môn cần hỗ trợ', value: data?.summary.courseCount, description: 'Học phần có nhu cầu học lại', Icon: BookOpen, tone: 'orange' },
    { label: 'Lượt sinh viên có nhu cầu', value: data?.summary.demandStudentCount, description: 'Một sinh viên có thể cần nhiều môn', Icon: Users, tone: 'blue' },
    { label: 'Lớp hỗ trợ đề xuất', value: data?.summary.proposedClassCount, description: 'Số lớp tham khảo theo nhu cầu từng môn', Icon: Layers3, tone: 'emerald' },
  ] as const;
  const items = data?.items.slice(0, 5) ?? [];
  const maxDemand = Math.max(1, ...items.map(item => item.demandStudentCount));

  return <section aria-labelledby="learning-statistics-title" aria-busy={loading} className={educationPanelClass}>
    <div className={`${educationSectionHeaderClass} flex flex-wrap items-start justify-between gap-4`}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><BookOpen size={21} aria-hidden="true" /></span>
        <div className="min-w-0"><h2 id="learning-statistics-title" className="text-lg font-bold tracking-tight text-slate-900">Thống kê học tập</h2><p className="mt-1 text-sm leading-6 text-[var(--ojt-muted)]">Nhu cầu học lại và kế hoạch lớp hỗ trợ cho học kỳ được chọn.</p></div>
      </div>
      <Link to="/education/ai-class-proposals" className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>Xem chi tiết <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </div>

    <div className={`${educationPanelBodyClass} space-y-5`}>
      <div className={educationFilterClass}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex w-full min-w-0 flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-end">
            <label htmlFor="support-statistics-period" className="block min-w-0 space-y-2 text-xs font-semibold text-slate-600">
              <span className="flex items-center gap-1.5"><CalendarDays size={14} className="text-orange-600" aria-hidden="true" />Kỳ thống kê</span>
              <select id="support-statistics-period" value={period?.id ?? ''} onChange={event => onPeriodChange(event.target.value)} disabled={!periods.length} className={`${educationInputClass} sm:min-w-44`}>
                {!period && <option value="">{periods.length ? 'Chọn kỳ học' : loading ? 'Đang tải học kỳ…' : 'Chưa có học kỳ phù hợp'}</option>}
                {periods.map(item => <option key={item.id} value={item.id}>{item.name || item.code}</option>)}
              </select>
            </label>
            <label htmlFor="support-statistics-major" className="block min-w-0 space-y-2 text-xs font-semibold text-slate-600">
              Chuyên ngành
              <select
                id="support-statistics-major"
                value={selectedMajor}
                onChange={event => onMajorChange(event.target.value)}
                disabled={majorsLoading || !majors.length}
                className={`${educationInputClass} block sm:min-w-44`}
              >
                <option value="">Tất cả chuyên ngành</option>
                {majors.map(major => <option key={major.id} value={major.id}>{major.name}</option>)}
              </select>
            </label>
          </div>
          <button type="button" onClick={onRefresh} disabled={loading} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />Tải lại thống kê</button>
        </div>
        <p className="mt-3 text-xs leading-5 text-[var(--ojt-muted)]">Mặc định chọn kỳ hiện tại đến hết ngày bắt đầu Block 3; từ ngày tiếp theo chọn kỳ kế tiếp. Chuyên ngành được đồng bộ với bộ lọc Phạm vi thống kê.</p>
      </div>

      {error && <ErrorNotice message={error} action={<button type="button" onClick={onRefresh} disabled={loading} className={educationSecondaryButtonClass}><RefreshCw size={15} aria-hidden="true" />Thử tải lại</button>} />}
      <div className="grid gap-4 md:grid-cols-3">
        {cards.map(({ label, value, description, Icon, tone }) => <EducationStatCard key={label} label={label} value={formatNumber(error ? null : value ?? null)} description={description} icon={<Icon size={21} aria-hidden="true" />} tone={tone} loading={loading} />)}
      </div>

      <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-[var(--ojt-surface)]">
        <div className={`${educationSectionHeaderClass} flex flex-wrap items-center justify-between gap-3`}>
          <h3 className="education-section-heading text-base font-semibold text-slate-900">Top 5 học phần có nhu cầu cao nhất</h3>
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600">{!loading && !error && data ? `${data.summary.courseCount} môn có nhu cầu` : period?.code ?? 'Chưa chọn kỳ'}</span>
        </div>
        {error ? <EmptyState title="Chưa thể hiển thị danh sách học phần" description="Tải lại thống kê để xem dữ liệu của phạm vi đã chọn." /> : loading || !items.length ? <EmptyState loading={loading} loadingTitle="Đang tải nhu cầu học phần…" title={period ? 'Chưa có nhu cầu học lại' : periods.length ? 'Chọn kỳ thống kê' : 'Chưa có học kỳ phù hợp'} description={period ? 'Không có học phần cần hỗ trợ trong kỳ và chuyên ngành đã chọn.' : 'Chọn kỳ trong bộ lọc hoặc cấu hình lịch Block 3 để tổng hợp nhu cầu lớp hỗ trợ.'} /> : <div role="region" aria-label="Học phần có nhu cầu cao nhất" tabIndex={0} className={educationTableScrollClass}>
          <table className={`${educationTableClass} min-w-[600px]`}>
            <thead className={educationTableHeadClass}><tr><th scope="col" className={educationTableHeaderCellClass}>Học phần</th><th scope="col" className={`${educationTableHeaderCellClass} w-2/5`}>Lượt sinh viên</th><th scope="col" className={`${educationTableHeaderCellClass} text-right`}>Lớp đề xuất</th></tr></thead>
            <tbody>{items.map((item, index) => <tr key={item.courseId} className={educationTableRowClass}>
              <td className={educationTableCellClass}><div className="flex items-start gap-3"><span className="mt-0.5 text-xs font-medium tabular-nums text-slate-400">{String(index + 1).padStart(2, '0')}</span><div><span className={educationTableCodeClass}>{item.courseCode}</span><p className="mt-1 text-xs leading-5 text-slate-500">{item.courseName}</p></div></div></td>
              <td className={educationTableCellClass}><div className="flex items-center gap-3"><div aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-orange-50"><div className="h-full rounded-full bg-orange-400" style={{ width: `${item.demandStudentCount / maxDemand * 100}%` }} /></div><span className="min-w-6 text-right font-semibold tabular-nums text-slate-800">{formatNumber(item.demandStudentCount)}</span></div></td>
              <td className={`${educationTableCellClass} text-right`}><span className="inline-flex rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 font-semibold tabular-nums text-slate-700">{formatNumber(item.proposedClassCount)}</span></td>
            </tr>)}</tbody>
          </table>
        </div>}
        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-xs leading-5 text-slate-500"><span>Đề xuất 1 lớp cho 1 đến 35 sinh viên, 2 lớp nếu trên 35 sinh viên. Đề xuất phục vụ tham khảo.</span>{data && !error && !loading && <span>Cập nhật {formatDate(data.computedAt)}</span>}</div>
      </div>
    </div>
  </section>;
}
