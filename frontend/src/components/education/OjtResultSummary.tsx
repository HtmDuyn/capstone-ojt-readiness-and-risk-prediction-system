import { Pie, PieChart } from 'recharts';
import { useId } from 'react';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { useReducedMotion } from '@/hooks/shared/useReducedMotion';

export interface OjtResultGroup {
  label: string;
  count: number;
  color: string;
  gradientTo?: string;
}

const countFormat = new Intl.NumberFormat('vi-VN');
const shareFormat = new Intl.NumberFormat('vi-VN', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function OjtResultSummary({ groups }: { groups: OjtResultGroup[] }) {
  const reducedMotion = useReducedMotion();
  const gradientId = `ojt-summary-${useId()}`;
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const share = (count: number) => total > 0 ? count / total : 0;
  const config = Object.fromEntries(groups.map((group, index) => (
    [`result${index}`, { label: group.label, color: group.color }]
  ))) satisfies ChartConfig;
  const data = groups.map((group, index) => ({
    name: `result${index}`,
    count: group.count,
    fill: group.gradientTo ? `url(#${gradientId}-${index})` : `var(--color-result${index})`,
  }));

  return <div className="min-w-0 space-y-3">
    <div className="relative mx-auto w-full max-w-72">
      <ChartContainer config={config} className="aspect-[2/1] min-w-0 w-full" role="group" aria-label="Tỷ lệ kết quả xét điều kiện OJT">
        <PieChart accessibilityLayer>
          <defs>
            {groups.map((group, index) => group.gradientTo && (
              <linearGradient key={group.label} id={`${gradientId}-${index}`} x1="0" y1="1" x2="0.85" y2="0">
                <stop offset="0%" stopColor={group.color} />
                <stop offset="100%" stopColor={group.gradientTo} />
              </linearGradient>
            ))}
          </defs>
          <ChartTooltip cursor={false} content={<ChartTooltipContent
            hideLabel
            nameKey="name"
            formatter={(value, name) => <div className="flex min-w-0 flex-wrap justify-between gap-x-3 gap-y-1">
              <span className="text-[var(--ojt-muted)]">{config[String(name)]?.label ?? name}</span>
              <span className="font-semibold tabular-nums text-[var(--ojt-ink)]">{countFormat.format(Number(value))} sinh viên</span>
            </div>}
          />} />
          <Pie data={data} dataKey="count" nameKey="name" cy="94%" innerRadius="125%" outerRadius="176%"
            startAngle={180} endAngle={0} paddingAngle={groups.filter(group => group.count > 0).length > 1 ? 2 : 0}
            cornerRadius={4} stroke="none" isAnimationActive={!reducedMotion} />
        </PieChart>
      </ChartContainer>
      <p className="pointer-events-none absolute inset-x-0 bottom-1.5 flex flex-col items-center gap-1 text-center">
        <strong className="text-3xl font-semibold leading-none tabular-nums text-[var(--ojt-ink)] sm:text-4xl">{countFormat.format(total)}</strong>
        <span className="text-xs leading-4 text-[var(--ojt-muted)]">sinh viên có kết luận</span>
      </p>
    </div>
    <dl className="divide-y divide-[var(--education-rule)]">
      {groups.map(group => (
        <div key={group.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
          <dt className="flex min-w-0 items-center gap-2 text-[var(--ojt-ink)]">
            <span aria-hidden="true" className="h-2 w-3 shrink-0 rounded-sm" style={{ backgroundColor: group.color }} />
            {group.label}
          </dt>
          <dd className="ml-auto flex flex-wrap items-baseline justify-end gap-x-3 tabular-nums">
            <span className="font-semibold text-[var(--ojt-ink)]">{countFormat.format(group.count)} sinh viên</span>
            <span className="min-w-[4ch] text-right text-xs text-[var(--ojt-muted)]">{shareFormat.format(share(group.count))}</span>
          </dd>
        </div>
      ))}
    </dl>
  </div>;
}
