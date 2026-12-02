import { ArrowUpRight, BookOpen, CalendarDays, Layers3, RefreshCw, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AcademicPeriod } from '@/types/education/dashboard.types';
import type { RetakeClassReport } from '@/types/education/reporting.types';
import { formatDate, formatNumber } from '@/utils/education/educationDashboard';
import { EmptyState, ErrorNotice } from './EducationUi';

interface Props {
  periods: AcademicPeriod[];
  period: AcademicPeriod | null;
  onPeriodChange: (id: string) => void;
  majorName: string;
  loading: boolean;
  error: string;
  data: RetakeClassReport | null;
  onRefresh: () => void;
}

export function EducationLearningStatistics({ periods, period, onPeriodChange, majorName, loading, error, data, onRefresh }: Props) {
  const cards = [
    { label: 'Môn cần hỗ trợ', value: data?.summary.courseCount, description: 'Học phần có nhu cầu học lại', Icon: BookOpen, color: 'bg-orange-50 text-orange-600' },
    { label: 'Lượt sinh viên có nhu cầu', value: data?.summary.demandStudentCount, description: 'Một sinh viên có thể cần nhiều môn', Icon: Users, color: 'bg-blue-50 text-blue-600' },
    { label: 'Lớp hỗ trợ đề xuất', value: data?.summary.proposedClassCount, description: 'Số lớp tham khảo theo nhu cầu từng môn', Icon: Layers3, color: 'bg-emerald-50 text-emerald-600' },
  ];
  const items = data?.items.slice(0, 5) ?? [];
  const maxDemand = Math.max(1, ...items.map(item => item.demandStudentCount));
  return <section aria-labelledby="learning-statistics-title" aria-busy={loading} className="bg-slate-50/70 px-5 py-6 md:px-7">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 id="learning-statistics-title" className="text-lg font-bold text-slate-900">Thống kê học tập</h2><p className="mt-1 text-sm text-slate-500">Nhu cầu học lại và kế hoạch lớp hỗ trợ cho học kỳ sắp tới.</p></div>
      <Link to="/education/ai-class-proposals" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-orange-700 hover:bg-orange-50">Xem chi tiết <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </div>
    <div className="my-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center gap-3"><CalendarDays size={18} className="text-orange-500" aria-hidden="true" /><label htmlFor="support-statistics-period" className="text-sm font-medium text-slate-700">Kỳ thống kê</label><select id="support-statistics-period" value={period?.id ?? ''} onChange={event => onPeriodChange(event.target.value)} disabled={!periods.length} className="min-h-10 max-w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 focus:outline-orange-500">{!periods.length && <option value="">Chưa có học kỳ sắp tới</option>}{periods.map(item => <option key={item.id} value={item.id}>{item.name || item.code}</option>)}</select><span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">{majorName}</span></div>
      <button type="button" onClick={onRefresh} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />Tải lại thống kê</button>
    </div>
    <p className="mb-4 text-xs leading-5 text-slate-500">Kỳ thống kê được chọn riêng cho nhu cầu lớp hỗ trợ; chuyên ngành áp dụng theo bộ lọc phía trên.</p>
    {error ? <div role="alert" className="mb-4"><ErrorNotice message={error} /><p className="mt-2 text-sm text-slate-600">Bấm “Tải lại thống kê” để thử lại.</p></div> : null}
    <div className="grid gap-4 sm:grid-cols-3">
      {cards.map(({ label, value, description, Icon, color }) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-600">{label}</p><span className={`rounded-xl p-2.5 ${color}`}><Icon size={19} aria-hidden="true" /></span></div>{loading ? <div role="status" aria-label={`Đang tải ${label.toLowerCase()}`} className="my-3 h-9 w-16 animate-pulse rounded-md bg-slate-100" /> : <p className="my-2 text-4xl font-bold tracking-tight tabular-nums text-slate-900">{formatNumber(error ? null : value ?? null)}</p>}<p className="text-xs leading-5 text-slate-500">{description}</p></div>)}
    </div>
    <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4"><h3 className="font-bold text-slate-800">Top 5 học phần có nhu cầu cao nhất</h3><span className="text-xs text-slate-500">{!loading && !error && data ? `${data.summary.courseCount} môn có nhu cầu` : period?.code ?? 'Chưa chọn kỳ'}</span></div>
      {error ? <p className="p-6 text-sm text-slate-500">Chưa thể hiển thị danh sách học phần.</p> : loading || !items.length ? <div className="p-5"><EmptyState loading={loading} title={period ? 'Chưa có nhu cầu học lại' : 'Chưa có học kỳ sắp tới'} description={period ? 'Không có học phần cần hỗ trợ trong kỳ và chuyên ngành đã chọn.' : 'Cần cấu hình một học kỳ sắp tới để tổng hợp nhu cầu lớp hỗ trợ.'} /></div> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th scope="col" className="px-5 py-3">Học phần</th><th scope="col" className="w-2/5 px-5 py-3">Lượt sinh viên</th><th scope="col" className="px-5 py-3 text-right">Lớp đề xuất</th></tr></thead><tbody className="divide-y divide-slate-100">{items.map((item, index) => <tr key={item.courseId} className="hover:bg-orange-50/40"><td className="px-5 py-4"><div className="flex items-start gap-3"><span className="mt-0.5 text-xs font-medium text-slate-400">{String(index + 1).padStart(2, '0')}</span><div><p className="font-bold text-slate-800">{item.courseCode}</p><p className="mt-1 text-xs leading-5 text-slate-500">{item.courseName}</p></div></div></td><td className="px-5 py-4"><div className="flex items-center gap-3"><div aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-orange-50"><div className="h-full rounded-full bg-orange-400" style={{ width: `${item.demandStudentCount / maxDemand * 100}%` }} /></div><span className="min-w-6 text-right font-bold tabular-nums text-slate-800">{formatNumber(item.demandStudentCount)}</span></div></td><td className="px-5 py-4 text-right"><span className="inline-flex rounded-lg bg-blue-50 px-3 py-1 font-bold tabular-nums text-blue-700">{formatNumber(item.proposedClassCount)}</span></td></tr>)}</tbody></table></div>}
      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 px-5 py-3 text-xs leading-5 text-slate-500"><span>1–35 sinh viên: 1 lớp · Trên 35 sinh viên: 2 lớp. Đề xuất phục vụ tham khảo.</span>{data && !error && !loading && <span>Cập nhật {formatDate(data.computedAt)}</span>}</div>
    </div>
  </section>;
}
