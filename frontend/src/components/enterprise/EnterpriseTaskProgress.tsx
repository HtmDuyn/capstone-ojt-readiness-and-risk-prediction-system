import { useId, useState } from 'react';
import { ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EnterpriseDonutChart } from '@/components/enterprise/EnterpriseDonutChart';
import type { DashboardTaskSummary } from '@/services/enterpriseService';

export function EnterpriseTaskProgress({ summary, loading, error }: {
  summary: DashboardTaskSummary;
  loading: boolean;
  error: string | null;
}) {
  const headingId = useId();
  const [tooltipPortal, setTooltipPortal] = useState<HTMLDivElement | null>(null);
  const percentage = summary.total > 0 ? Math.round(summary.completed / summary.total * 100) : 0;
  const metrics = [
    { label: 'Hoàn thành', value: summary.completed, color: 'text-[var(--ojt-chart-strong)]' },
    { label: 'Đang làm', value: summary.inProgress, color: 'text-[var(--ojt-ink)]' },
    { label: 'Chưa bắt đầu', value: summary.todo, color: 'text-[var(--ojt-muted)]' },
  ];

  return <article aria-labelledby={headingId} className="ojt-dashboard-panel">
    <header className="ojt-dashboard-heading">
      <div className="min-w-0">
        <h3 id={headingId} className="flex items-center gap-2 text-base font-semibold">
          <ListChecks aria-hidden="true" size={17} className="shrink-0 text-[var(--ojt-accent)]" />Tiến độ nhiệm vụ
        </h3>
      </div>
      <Link to="/enterprise/interns" className="ojt-dashboard-link">Quản lý nhiệm vụ</Link>
    </header>

    {loading ? <p role="status" className="ojt-dashboard-message">Đang tải tiến độ nhiệm vụ…</p> : error ? <p role="alert" className="ojt-dashboard-message">{error}</p> : <div className="p-4">
      <div className="flex items-center gap-4">
        <div className="h-28 w-28 shrink-0 sm:h-32 sm:w-32">
          <EnterpriseDonutChart
            segments={summary.total > 0 ? [
              { label: 'Đã hoàn thành', value: summary.completed, color: 'var(--ojt-chart-strong)', gradientTo: 'var(--ojt-chart-mid)' },
              { label: 'Chưa hoàn thành', value: Math.max(0, summary.total - summary.completed), color: 'var(--ojt-chart-track)' },
            ] : []}
            label={`Tiến độ nhiệm vụ: ${percentage}% hoàn thành, ${summary.completed}/${summary.total} nhiệm vụ`}
            tooltipPortal={tooltipPortal} tooltipClassName="ojt-dashboard-chart-tooltip"
            innerRadius="72%" appearance="continuous" unit="nhiệm vụ"
          >
            <span className="text-xl font-extrabold tracking-tight tabular-nums text-[var(--ojt-accent)] sm:text-2xl">{percentage}%</span>
            <span className="mt-0.5 text-xs font-medium text-[var(--ojt-muted)]">hoàn thành</span>
          </EnterpriseDonutChart>
        </div>

        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-[var(--ojt-line)] pb-2 text-xs text-[var(--ojt-muted)]">
            <span>Đã giao</span><strong className="font-semibold tabular-nums text-[var(--ojt-ink)]">{summary.total.toLocaleString('vi-VN')} nhiệm vụ</strong>
          </p>
          <dl className="space-y-2 pt-2">
            {metrics.map(metric => <div key={metric.label} className="flex items-center justify-between gap-2">
              <dt className="flex min-w-0 items-center gap-2 text-xs text-[var(--ojt-muted)]">{metric.label}</dt>
              <dd className={'shrink-0 text-base font-extrabold tabular-nums '+metric.color}>{metric.value.toLocaleString('vi-VN')}</dd>
            </div>)}
          </dl>
          {summary.overdue > 0 && <p className="mt-2 text-xs font-medium text-[var(--ojt-warning)]">{summary.overdue.toLocaleString('vi-VN')} nhiệm vụ quá hạn</p>}
          {summary.total === 0 && <p className="mt-2 text-xs text-[var(--ojt-muted)]">Chưa có nhiệm vụ được giao.</p>}
        </div>
      </div>
      {summary.total > 0 && <div ref={setTooltipPortal} data-chart-details="tasks" className="ojt-dashboard-chart-details" />}
    </div>}
  </article>;
}
