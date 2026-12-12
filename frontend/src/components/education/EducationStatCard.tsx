import type { ReactNode } from 'react';
import { educationPanelClass } from '@/utils/education/educationWorkspaceUi';

const tones = {
  orange: { surface: 'from-orange-50/80', icon: 'border-orange-100 text-orange-600' },
  blue: { surface: 'from-blue-50/80', icon: 'border-blue-100 text-blue-600' },
  emerald: { surface: 'from-emerald-50/80', icon: 'border-emerald-100 text-emerald-600' },
  rose: { surface: 'from-rose-50/80', icon: 'border-rose-100 text-rose-600' },
  amber: { surface: 'from-amber-50/80', icon: 'border-amber-100 text-amber-700' },
  slate: { surface: 'from-slate-50', icon: 'border-slate-200 text-slate-600' },
};

export function EducationStatCard({ label, value, icon, tone = 'orange', description, loading = false, unit }: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: keyof typeof tones;
  description?: ReactNode;
  loading?: boolean;
  unit?: string;
}) {
  const colors = tones[tone];
  return <article aria-busy={loading} className={`${educationPanelClass} flex h-full flex-col bg-gradient-to-br ${colors.surface} via-white to-white p-4 sm:p-5 xl:p-6`}>
    <div className="flex min-h-12 items-start justify-between gap-3">
      <p className="min-w-0 break-words text-sm font-semibold leading-6 text-slate-600">{label}</p>
      <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-2xl border bg-white shadow-sm shadow-slate-100/60 ${colors.icon}`}>{icon}</span>
    </div>
    <div className="mt-3 flex min-h-10 flex-wrap items-baseline gap-x-2.5 gap-y-1 break-words text-[32px] font-bold leading-tight tracking-tight tabular-nums text-slate-900 sm:text-4xl">
      {loading ? <span role="status" aria-label={`Đang tải ${label.toLowerCase()}`} className="h-10 w-20 rounded-lg bg-slate-200/60 motion-safe:animate-pulse"><span className="sr-only">Đang tải {label.toLowerCase()}…</span></span> : <>{typeof value === 'number' ? value.toLocaleString('vi-VN') : value ?? '—'}{unit && value != null && value !== '—' && <span className="text-xs font-medium tracking-normal text-slate-500">{unit}</span>}</>}
    </div>
    {description && <div className="mt-3 min-h-10 flex-1 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500 sm:mt-4">{!loading && value == null ? 'Chưa có số liệu để hiển thị' : description}</div>}
  </article>;
}
