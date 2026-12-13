import type { ReactNode } from 'react';
import { educationPanelClass } from '@/utils/education/educationWorkspaceUi';

type StatTone = 'orange' | 'blue' | 'emerald' | 'rose' | 'amber' | 'slate';

export function EducationStatCard({ label, value, icon, tone = 'orange', description, loading = false, unit }: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: StatTone;
  description?: ReactNode;
  loading?: boolean;
  unit?: string;
}) {
  return <article aria-busy={loading} data-tone={tone} className={`${educationPanelClass} education-stat flex h-full flex-col gap-2 px-4 py-3 sm:px-5 sm:py-4`}>
    <div className="flex items-start justify-between gap-3">
      <p className="min-w-0 break-words text-sm font-semibold leading-5 text-slate-600">{label}</p>
      <span aria-hidden="true" className="education-stat-icon shrink-0">{icon}</span>
    </div>
    <div className="flex min-h-9 flex-wrap items-baseline gap-x-2 gap-y-1 break-words text-2xl font-bold leading-tight tracking-tight tabular-nums sm:text-3xl">
      {loading ? <span role="status" aria-label={`Đang tải ${label.toLowerCase()}`} className="h-8 w-16 rounded-md bg-slate-200/60 motion-safe:animate-pulse"><span className="sr-only">Đang tải {label.toLowerCase()}…</span></span> : <>{typeof value === 'number' ? value.toLocaleString('vi-VN') : value ?? '—'}{unit && value != null && value !== '—' && <span className="text-xs font-medium tracking-normal text-slate-600">{unit}</span>}</>}
    </div>
    {description && <div className="text-xs leading-5 text-slate-600">{!loading && value == null ? 'Chưa có số liệu để hiển thị' : description}</div>}
  </article>;
}
