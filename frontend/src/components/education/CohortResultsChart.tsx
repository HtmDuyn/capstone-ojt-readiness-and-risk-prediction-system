import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import { useId } from 'react';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { useReducedMotion } from '@/hooks/shared/useReducedMotion';

const countFormat = new Intl.NumberFormat('vi-VN');
const config = {
  eligible: { label: 'Đủ điều kiện', color: 'var(--education-chart-eligible)' },
  ineligible: { label: 'Chưa đủ điều kiện', color: 'var(--education-chart-ineligible)' },
} satisfies ChartConfig;

interface CohortResult {
  label: string;
  eligible: number;
  ineligible: number;
}

export function CohortResultsChart({ results }: { results: CohortResult[] }) {
  const reducedMotion = useReducedMotion();
  const gradientId = `ojt-cohort-${useId()}`;
  const rows = results.map(row => ({ ...row, total: row.eligible + row.ineligible }));

  return (
    <div className="min-w-0 overflow-x-auto overscroll-x-contain">
      <ChartContainer config={config} className="aspect-auto h-[220px] min-w-0 w-full tabular-nums sm:h-[248px]"
        style={{ minWidth: 40 + rows.length * 72 }} role="group" aria-label="Biểu đồ cột so sánh kết quả OJT theo khóa"
        aria-description={rows.map(({ label, eligible, ineligible, total }) =>
          `${label}: ${countFormat.format(eligible)} đủ điều kiện, ${countFormat.format(ineligible)} chưa đủ điều kiện, tổng ${countFormat.format(total)} sinh viên.`
        ).join(' ')}>
        <BarChart accessibilityLayer data={rows} margin={{ top: 20, right: 8, left: 0, bottom: 4 }} barGap={5} barCategoryGap="24%">
          <defs>
            {Object.entries(config).map(([series, { color }]) => (
              <linearGradient key={series} id={`${gradientId}-${series}`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor={color} />
                <stop offset="100%" stopColor={`var(--education-chart-${series}-light)`} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--education-rule)" />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tickMargin={8} />
          <YAxis allowDecimals={false} domain={[0, 'auto']} axisLine={false} tickLine={false} tickCount={5} width={32} />
          <ChartTooltip content={<ChartTooltipContent
            className="tabular-nums"
            labelFormatter={(label, payload) => <span className="flex flex-wrap justify-between gap-x-3 gap-y-1">
              {label}<span className="font-normal text-[var(--ojt-muted)]">Tổng {countFormat.format(payload[0]?.payload?.total ?? 0)}</span>
            </span>}
            formatter={(value, name) => {
              const series = name === 'eligible' ? config.eligible : config.ineligible;
              return <span className="flex w-full items-center gap-2">
                <span aria-hidden="true" className="size-2 shrink-0 rounded-sm" style={{ backgroundColor: series.color }} />
                <span>{series.label}</span>
                <span className="ml-auto pl-2 font-semibold">{countFormat.format(Number(value))}</span>
              </span>;
            }}
          />} />
          {Object.keys(config).map(series => (
            <Bar key={series} dataKey={series} fill={`url(#${gradientId}-${series})`} radius={[5, 5, 0, 0]}
              maxBarSize={32} isAnimationActive={!reducedMotion}>
              <LabelList dataKey={series} position="top" offset={5} className="fill-[var(--ojt-ink)] font-medium"
                formatter={value => Number(value) > 0 ? countFormat.format(Number(value)) : ''} />
            </Bar>
          ))}
        </BarChart>
      </ChartContainer>
    </div>
  );
}
