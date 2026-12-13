import { EducationNotice, EmptyState, ErrorNotice, LoadingState, SectionTitle } from '@/components/education/EducationUi';
import { CohortResultsChart } from '@/components/education/CohortResultsChart';
import { OjtResultSummary } from '@/components/education/OjtResultSummary';
import { EducationStatCard } from '@/components/education/EducationStatCard';
import { PageBanner } from '@/components/common/PageBanner';
import { useEducationDashboard } from '@/hooks/education/useEducationDashboard';
import { AlertTriangle, BarChart3, BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, FileDown, Info, PieChart, Users } from 'lucide-react';
import React from 'react';
import { EducationLearningStatistics } from '@/components/education/EducationLearningStatistics';
import { educationPanelBodyClass, educationInputClass, educationPanelClass, educationSecondaryButtonClass, educationSectionHeaderClass } from '@/utils/education/educationWorkspaceUi';

export const EducationDashboard: React.FC = () => {
  const { academicYears, selectedYear, selectedPeriod, setSelectedPeriod, majors, selectedMajor, setSelectedMajor, exporting, filtersLoading, dashboardLoading, supportProposalLoading, supportProposalError, supportProposalData, supportPeriod, supportPeriods, setSupportPeriodId, handleRefresh, dashboardWarning, filtersError, dashboardError, filteredPeriods, totalStudents, eligibleStudents, ineligibleStudents, assessedStudents, periodStatistics, handleYearChange, handleExport } = useEducationDashboard();
  const cohortResults = periodStatistics.filter(period => period.label !== 'Chưa phân khóa' && period.eligible + period.ineligible > 0);
  const ojtGroups = [
    { label: 'Đủ điều kiện', count: eligibleStudents ?? 0, color: 'var(--education-chart-eligible)', gradientTo: 'var(--education-chart-eligible-light)' },
    { label: 'Chưa đủ điều kiện', count: ineligibleStudents ?? 0, color: 'var(--education-chart-ineligible)', gradientTo: 'var(--education-chart-ineligible-light)' },
  ];
  return (
    <div className="min-w-0 space-y-5">
      <PageBanner
        variant="education"
        title="Tổng quan học vụ và OJT"
        badge="Phòng Đào tạo"
        description="Theo dõi tình hình học tập, điều kiện thực tập OJT và các chỉ số học vụ của sinh viên."
      >
        <ul className="education-banner-flow" aria-label="Luồng quản lý đào tạo và OJT">
          <li><BookOpen size={14} aria-hidden="true" /> Quản lý học vụ</li>
          <li><ClipboardCheck size={14} aria-hidden="true" /> Xét điều kiện OJT</li>
          <li><Users size={14} aria-hidden="true" /> Bàn giao sinh viên</li>
        </ul>
      </PageBanner>
      <section className={educationPanelClass} aria-labelledby="dashboard-filters-title">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <CalendarDays size={19} className="shrink-0 text-[var(--ojt-menu-accent-ink)]" aria-hidden="true" />
            <div><h2 id="dashboard-filters-title" className="break-words text-base font-semibold text-slate-900">Phạm vi thống kê</h2><p className="text-xs leading-5 text-slate-500">Chọn phạm vi để theo dõi số liệu phù hợp.</p></div>
          </div>
          <div className="flex w-full shrink-0 flex-col items-stretch gap-1 sm:ml-auto sm:w-auto sm:items-end">
            <button type="button" disabled={exporting || dashboardLoading} onClick={handleExport} title="Xuất CSV nhu cầu học phần theo phạm vi đang chọn" className={`${educationSecondaryButtonClass} w-full sm:w-auto`}>
              <FileDown size={16} aria-hidden="true" />{exporting ? 'Đang xuất...' : 'Xuất báo cáo'}
            </button>
            <span className="text-center text-xs text-slate-500 sm:text-right">CSV nhu cầu học phần</span>
          </div>
        </div>
        <div className="min-w-0 space-y-3 px-4 pb-3 pt-2 sm:px-5">
          <div className="education-dashboard-scope grid gap-3 md:grid-cols-3">
            <label htmlFor="dashboard-year" className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Năm học
              <select id="dashboard-year" value={selectedYear} onChange={handleYearChange} disabled={filtersLoading} className={educationInputClass}>
                <option value="">Tất cả năm học</option>
                {academicYears.map(year => <option key={year.id} value={year.id}>{year.code}</option>)}
              </select>
            </label>
            <label htmlFor="dashboard-period" className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Kỳ học
              <select id="dashboard-period" value={selectedPeriod} onChange={event => setSelectedPeriod(event.target.value)} disabled={filtersLoading} className={educationInputClass}>
                <option value="">Tất cả kỳ học</option>
                {filteredPeriods.map(period => <option key={period.id} value={period.id}>{period.name}</option>)}
              </select>
            </label>
            <label htmlFor="dashboard-major" className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">Chuyên ngành
              <select id="dashboard-major" value={selectedMajor} onChange={event => setSelectedMajor(event.target.value)} disabled={filtersLoading} className={educationInputClass}>
                <option value="">Tất cả chuyên ngành</option>
                {majors.map(major => <option key={major.id} value={major.id}>{major.name}</option>)}
              </select>
            </label>
          </div>
          {filtersError && <ErrorNotice message={filtersError} />}
          {filtersLoading && <LoadingState title="Đang tải bộ lọc thống kê…" compact />}
          <div className="flex items-start gap-2 border-t border-[var(--education-rule)] pt-2.5 text-xs leading-5 text-slate-500">
            <Info size={15} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
            <p>{selectedPeriod
              ? 'Số liệu được lọc theo kỳ học hiện tại trong hồ sơ sinh viên; kết quả xét OJT là kết quả đã lưu gần nhất của các sinh viên trong phạm vi này.'
              : selectedYear
                ? 'Năm học chỉ lọc danh sách kỳ học; số liệu bên dưới vẫn tổng hợp toàn hệ thống. Kết quả xét điều kiện OJT phục vụ theo dõi, chưa phải quyết định chính thức.'
                : 'Dữ liệu tổng hợp theo phạm vi đã chọn, mỗi sinh viên được tính một lần. Kết quả xét điều kiện OJT phục vụ công tác theo dõi và chuẩn bị thực tập, chưa phải quyết định chính thức.'}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="dashboard-overview-title" className="space-y-2.5">
        <h2 id="dashboard-overview-title" className="text-base font-semibold text-slate-900">Thống kê tổng quan</h2>
        {dashboardWarning && <EducationNotice tone="warning" role="status">{dashboardWarning}</EducationNotice>}
        {dashboardError && <ErrorNotice message={`Dashboard: ${dashboardError}`} />}
        <div className="grid gap-3 md:grid-cols-3">
          <EducationStatCard label="Tổng sinh viên" value={totalStudents} description="Sinh viên và tài khoản đang hoạt động" icon={<Users size={21} />} tone="blue" unit="sinh viên" loading={dashboardLoading && totalStudents === null} />
          <EducationStatCard label="Đủ điều kiện OJT" value={eligibleStudents} description="Theo kết quả xét OJT đã lưu" icon={<CheckCircle2 size={21} />} tone="emerald" unit="sinh viên" loading={dashboardLoading} />
          <EducationStatCard label="Chưa đủ điều kiện OJT" value={ineligibleStudents} description="Cần theo dõi điều kiện OJT" icon={<AlertTriangle size={21} />} tone="rose" unit="sinh viên" loading={dashboardLoading} />
        </div>
      </section>

      <section aria-labelledby="dashboard-ojt-title" className="ojt-dashboard-charts space-y-2.5">
        <h2 id="dashboard-ojt-title" className="text-base font-semibold text-slate-900">Thống kê điều kiện OJT</h2>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
          <div className={`${educationPanelClass} flex flex-col`}>
            <div className={educationSectionHeaderClass}><SectionTitle icon={<PieChart size={20} />} title="Tổng hợp kết quả xét điều kiện OJT" description="Kết quả xét đã lưu trong phạm vi thống kê." iconClass="bg-orange-50 text-orange-600" /></div>
            <div className={`${educationPanelBodyClass} flex flex-1 flex-col justify-center`}>
              {dashboardLoading ? <LoadingState title="Đang tải kết quả xét điều kiện OJT…" /> : dashboardError ? <ErrorNotice message={dashboardError} /> : assessedStudents === null || assessedStudents === 0 ? (
                <EmptyState title="Chưa có kết quả xét điều kiện OJT" description="Chưa có kết quả xét đã lưu trong phạm vi đang xem." />
              ) : <OjtResultSummary groups={ojtGroups} />}
            </div>
            <p className="border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs leading-5 text-slate-500 sm:px-6">Kết quả xét đã lưu của sinh viên trong phạm vi thống kê; không phải tỷ lệ của một kỳ OJT cụ thể.</p>
          </div>
          <div className={`${educationPanelClass} flex flex-col`}>
            <div className={educationSectionHeaderClass}><SectionTitle icon={<BarChart3 size={20} />} title="Kết quả xét điều kiện OJT theo khóa" description="Kết quả xét của từng khóa trong phạm vi đã chọn." iconClass="bg-orange-50 text-orange-600" /></div>
            <div className={`${educationPanelBodyClass} flex flex-1 flex-col justify-center`}>
              {dashboardLoading ? <LoadingState title="Đang tải thống kê theo khóa…" /> : dashboardError ? <ErrorNotice message={dashboardError} /> : cohortResults.length === 0 ? (
                <EmptyState title="Chưa có thống kê theo khóa" description="Chưa có kết quả xét đã lưu theo khóa trong phạm vi đang xem." />
              ) : <div>
                <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
                  {ojtGroups.map(group => <span key={group.label} className="flex items-center gap-2"><span className="h-2 w-3 rounded-sm" style={{ backgroundColor: group.color }} aria-hidden="true" />{group.label}</span>)}
                </div>
                <CohortResultsChart results={cohortResults} />
              </div>}
            </div>
            <p className="border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-xs leading-5 text-slate-500 sm:px-6">Số lượng sinh viên theo khóa</p>
          </div>
        </div>
      </section>

      <EducationLearningStatistics
        periods={supportPeriods} period={supportPeriod} onPeriodChange={setSupportPeriodId}
        majors={majors} selectedMajor={selectedMajor} onMajorChange={setSelectedMajor} majorsLoading={filtersLoading}
        loading={filtersLoading || supportProposalLoading} error={supportProposalError || filtersError}
        data={supportProposalData} onRefresh={handleRefresh}
      />
    </div>
  );
};

export default EducationDashboard;
