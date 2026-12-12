import { AlertTriangle, CheckCircle2, Database, Info, Loader2 } from 'lucide-react';
import React from 'react';

export interface EmptyStateProps {
  title: string;
  description?: string;
  loading?: boolean;
  loadingTitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  framed?: boolean;
  className?: string;
}

interface LoadingStateProps {
  title?: string;
  description?: string;
  compact?: boolean;
  framed?: boolean;
  className?: string;
}

const stateClass = (compact: boolean, framed: boolean, className: string) =>
  `flex min-w-0 flex-col items-center justify-center text-center ${compact ? 'min-h-28 px-4 py-5' : 'min-h-44 px-5 py-8 sm:px-6'} ${framed ? 'rounded-[22px] border border-slate-200/80 bg-white shadow-sm shadow-slate-100/60' : ''} ${className}`;

export function LoadingState({ title = 'Đang tải dữ liệu…', description, compact = false, framed = false, className = '' }: LoadingStateProps) {
  return <div role="status" aria-live="polite" aria-atomic="true" className={stateClass(compact, framed, className)}>
    <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl border border-orange-100 bg-orange-50/70 text-orange-600"><Loader2 size={22} className="motion-safe:animate-spin" /></span>
    <p className="mt-3 max-w-lg break-words text-sm font-semibold leading-6 text-slate-800">{title}</p>
    {description && <p className="mt-1 max-w-lg break-words text-sm leading-6 text-slate-500">{description}</p>}
  </div>;
}

export function EmptyState({ title, description, loading = false, loadingTitle, icon, action, compact = false, framed = false, className = '' }: EmptyStateProps) {
  if (loading) return <LoadingState title={loadingTitle} compact={compact} framed={framed} className={className} />;
  return <div role="status" className={stateClass(compact, framed, className)}>
    <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl border border-slate-200/80 bg-slate-50 text-slate-400">{icon ?? <Database size={22} />}</span>
    <p className="mt-3 max-w-lg break-words text-sm font-semibold leading-6 text-slate-800">{title}</p>
    {description && <p className="mt-1 max-w-lg break-words text-sm leading-6 text-slate-500">{description}</p>}
    {action && <div className="mt-4 flex max-w-full flex-wrap justify-center gap-3">{action}</div>}
  </div>;
}

type NoticeTone = 'error' | 'warning' | 'info' | 'success';
const noticeStyles = {
  error: { panel: 'border-rose-200 bg-rose-50/80 text-rose-800', icon: 'border-rose-100 text-rose-600', Icon: AlertTriangle },
  warning: { panel: 'border-amber-200 bg-amber-50/80 text-amber-900', icon: 'border-amber-100 text-amber-600', Icon: AlertTriangle },
  info: { panel: 'border-blue-200 bg-blue-50/70 text-blue-900', icon: 'border-blue-100 text-blue-600', Icon: Info },
  success: { panel: 'border-emerald-200 bg-emerald-50/70 text-emerald-900', icon: 'border-emerald-100 text-emerald-600', Icon: CheckCircle2 },
};

export function EducationNotice({ tone = 'info', title, children, action, className = '', id, role }: {
  tone?: NoticeTone;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  id?: string;
  role?: 'alert' | 'status';
}) {
  const { panel, icon, Icon } = noticeStyles[tone];
  return <div id={id} role={role ?? (tone === 'error' || tone === 'warning' ? 'alert' : 'status')} className={`flex min-w-0 flex-wrap items-start gap-3 rounded-2xl border p-4 text-sm sm:p-5 ${panel} ${className}`}>
    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-xl border bg-white/80 ${icon}`}><Icon size={19} /></span>
    <div className="min-w-0 flex-1 break-words leading-6">{title && <p className="mb-1 font-semibold">{title}</p>}<div>{children}</div></div>
    {action && <div className="flex w-full shrink-0 flex-wrap gap-3 sm:w-auto sm:items-center">{action}</div>}
  </div>;
}

export function ErrorNotice({ message, title, action, className, id }: { message: string; title?: string; action?: React.ReactNode; className?: string; id?: string }) {
  return <EducationNotice tone="error" title={title} action={action} className={className} id={id}>{message}</EducationNotice>;
}

export interface SectionTitleProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  iconClass: string;
}

export const SectionTitle: React.FC<SectionTitleProps> = ({
  icon,
  title,
  description,
  iconClass,
}) => (
  <div className="flex items-start gap-3">
    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
    >
      {icon}
    </div>

    <div className="min-w-0">
      <h3 className="text-base font-bold tracking-tight text-slate-900">{title}</h3>

      {description && (
        <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
      )}
    </div>
  </div>
);
