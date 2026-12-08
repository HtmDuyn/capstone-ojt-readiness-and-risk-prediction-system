import { useId } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';

const pipelineConfig = { value: { label: 'Số lượng sinh viên', color: 'var(--ojt-chart-strong)' } };
const quotaConfig = {
  totalQuota: { label: 'Tổng chỉ tiêu', color: 'var(--ojt-chart-strong)' },
  acceptedCount: { label: 'Đã tiếp nhận', color: 'var(--ojt-chart-mid)' },
  availableQuota: { label: 'Chỗ còn lại', color: 'var(--ojt-chart-slate)' },
};
const valueFormatter = (value: number) => value.toLocaleString('vi-VN');
const labelFormatter = (value: unknown) => typeof value === 'number' ? valueFormatter(value) : '';
const pipelineTicks: Record<string, [string, string]> = {
  'Từ chối': ['Từ', 'chối'],
  'Đã chốt DN': ['Đã chốt', 'DN'],
  'Chờ duyệt': ['Chờ', 'duyệt'],
  'Đang thực tập': ['Đang', 'thực tập'],
  'Hoàn thành': ['Hoàn', 'thành'],
};

export function OjtPipelineChart({ stats, reducedMotion }: {
  stats: Record<'rejected' | 'assigned' | 'waiting' | 'inProgress' | 'completed', number | null>;
  reducedMotion: boolean;
}) {
  const gradientId = `qhdn-pipeline-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const data = [
    { label: 'Từ chối', value: stats.rejected },
    { label: 'Đã chốt DN', value: stats.assigned },
    { label: 'Chờ duyệt', value: stats.waiting },
    { label: 'Đang thực tập', value: stats.inProgress },
    { label: 'Hoàn thành', value: stats.completed },
  ];
  if (data.every(item => item.value === null)) {
    return <p className="qhdn-overview-chart-message">Chưa có dữ liệu thống kê tổng hợp.</p>;
  }
  return <ChartContainer config={pipelineConfig} className="h-full w-full aspect-auto" role="img"
    aria-label={'Tiến độ OJT: ' + data.map(item => `${item.label}: ${item.value ?? 'chưa có dữ liệu'}`).join('; ')}>
    <BarChart accessibilityLayer data={data} margin={{ top: 24, right: 8, left: 0, bottom: 4 }}>
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="var(--ojt-banner)" />
          <stop offset="100%" stopColor="var(--ojt-chart-mid)" />
        </linearGradient>
      </defs>
      <CartesianGrid vertical={false} stroke="var(--ojt-line)" />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tickMargin={10} interval={0} height={38}
        tick={({ x, y, payload }) => <text x={x} y={y} textAnchor="middle" fill="var(--ojt-muted)" fontSize={11}>
          {(pipelineTicks[String(payload.value)] ?? [String(payload.value)]).map((line, index) => (
            <tspan key={line} x={x} dy={index === 0 ? 4 : 14}>{line}</tspan>
          ))}
        </text>} />
      <YAxis domain={[0, 'auto']} width={40} axisLine={false} tickLine={false} allowDecimals={false}
        tick={{ fontSize: 11, fill: 'var(--ojt-muted)' }} />
      <ChartTooltip cursor={{ fill: 'var(--ojt-paper)' }} content={<ChartTooltipContent
        color="var(--ojt-chart-strong)"
        formatter={(value, _name, item) => <div className="grid gap-1">
          <span className="font-semibold">{valueFormatter(Number(value))} sinh viên</span>
          {item.payload?.label === 'Hoàn thành' && <span className="max-w-44 whitespace-normal text-[var(--ojt-muted)]">Đã có điểm tổng kết doanh nghiệp hoặc đã hoàn thành hồ sơ thực tập.</span>}
        </div>} />} />
      <Bar dataKey="value" fill={`url(#${gradientId})`} radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={!reducedMotion} animationDuration={400}>
        <LabelList dataKey="value" position="top" formatter={labelFormatter} className="fill-[var(--ojt-ink)] text-xs font-semibold tabular-nums" />
      </Bar>
    </BarChart>
  </ChartContainer>;
}

export function EnterpriseQuotaChart({ partners, reducedMotion }: {
  partners: { id: number; code: string; name: string; acceptedCount: number; availableQuota: number; totalQuota: number }[];
  reducedMotion: boolean;
}) {
  if (!partners.length) return <p className="qhdn-overview-chart-message">Chưa có dữ liệu chỉ tiêu doanh nghiệp cho kỳ này.</p>;
  return <ChartContainer config={quotaConfig} className="h-full w-full aspect-auto" role="img"
    aria-label={'Chỉ tiêu doanh nghiệp: ' + partners.map(company => `${company.name}: tiếp nhận ${company.acceptedCount}, chỉ tiêu ${company.totalQuota}, còn ${company.availableQuota}`).join('; ')}>
    <AreaChart accessibilityLayer data={partners} margin={{ top: 16, right: 12, left: 0, bottom: 4 }}>
      <CartesianGrid vertical={false} stroke="var(--ojt-line)" />
      <XAxis dataKey="id" axisLine={false} tickLine={false} tickMargin={10} minTickGap={14}
        padding={{ left: 18, right: 18 }} tick={{ fontSize: 11, fill: 'var(--ojt-muted)' }}
        tickFormatter={id => { const company = partners.find(item => item.id === id); const text = company?.code || company?.name || ''; return text.length > 11 ? `${text.slice(0, 10)}…` : text; }} />
      <YAxis domain={[0, 'auto']} width={40} axisLine={false} tickLine={false} allowDecimals={false}
        tick={{ fontSize: 11, fill: 'var(--ojt-muted)' }} />
      <ChartTooltip cursor={{ stroke: 'var(--ojt-chart-soft)' }} content={<ChartTooltipContent
        labelFormatter={(_label, payload) => payload[0]?.payload?.name ?? ''}
        formatter={(_value, _name, item) => <div className="grid min-w-36 gap-2">
          {(['totalQuota', 'acceptedCount', 'availableQuota'] as const).map(key => <div key={key} className="flex items-center justify-between gap-3">
            <span className="text-[var(--ojt-muted)]">{quotaConfig[key].label}</span>
            <span className="font-semibold tabular-nums text-[var(--ojt-ink)]">{valueFormatter(Number(item.payload[key]))}</span>
          </div>)}
        </div>} />} />
      <ChartLegend content={<ChartLegendContent />} />
      <Area type="monotone" dataKey="totalQuota" stroke="var(--ojt-chart-strong)" strokeWidth={2}
        fill="var(--ojt-chart-soft)" fillOpacity={0.4} baseValue={0}
        dot={{ r: 3, strokeWidth: 2, stroke: 'var(--ojt-chart-strong)', fill: 'var(--ojt-surface)' }}
        activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--ojt-surface)', fill: 'var(--ojt-chart-strong)' }}
        isAnimationActive={!reducedMotion} animationDuration={400} />
    </AreaChart>
  </ChartContainer>;
}
