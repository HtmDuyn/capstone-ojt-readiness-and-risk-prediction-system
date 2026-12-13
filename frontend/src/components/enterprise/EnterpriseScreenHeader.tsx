import type { ReactNode } from 'react';

export function EnterpriseScreenHeader({ title, description, badge, breadcrumb, className, contentClassName, badgeClassName, children }: {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  breadcrumb?: ReactNode;
  className?: string;
  contentClassName?: string;
  badgeClassName?: string;
  children?: ReactNode;
}) {
  return <header className={`enterprise-hero recruitment-hero relative overflow-hidden text-[var(--ojt-surface)]${className ? ` ${className}` : ''}`}>
    <div className={`relative z-10 min-w-0${contentClassName ? ` ${contentClassName}` : ''}`}>
      {breadcrumb}
      <h1 className="break-words font-semibold">{title}</h1>
      {(description != null || badge != null) && <p className="mt-2 max-w-2xl break-words text-sm leading-relaxed text-[var(--ojt-banner-text)]">
        {description}
        {badge && <span className={badgeClassName ? `ml-2 align-middle ${badgeClassName}` : 'ml-2 inline-block rounded-full border border-[var(--ojt-banner-badge-line)] bg-[var(--ojt-banner-badge)] px-2.5 py-0.5 align-middle text-xs'}>{badge}</span>}
      </p>}
      {children}
    </div>
  </header>;
}
