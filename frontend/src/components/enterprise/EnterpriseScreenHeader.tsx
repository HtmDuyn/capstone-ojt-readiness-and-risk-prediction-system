export function EnterpriseScreenHeader({ title, description, badge }: { title: string; description: string; badge?: string }) {
  return <header className="enterprise-hero recruitment-hero relative overflow-hidden text-[var(--ojt-surface)]">
    <div className="relative z-10 min-w-0">
      <h1 className="break-words font-semibold">{title}</h1>
      <p className="mt-2 max-w-2xl break-words text-sm leading-relaxed text-[var(--ojt-banner-text)]">
        {description}
        {badge && <span className="ml-2 inline-block rounded-full border border-[var(--ojt-banner-badge-line)] bg-[var(--ojt-banner-badge)] px-2.5 py-0.5 align-middle text-xs">{badge}</span>}
      </p>
    </div>
  </header>;
}
