import './enterpriseScreens.css';

export function EnterpriseScreenHeader({ title, description }: { title: string; description: string }) {
  return <header className="enterprise-hero recruitment-hero relative overflow-hidden text-[var(--ojt-surface)]">
    <div className="relative z-10 min-w-0">
      <h1 className="break-words font-semibold">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ojt-banner-text)]">{description}</p>
    </div>
  </header>;
}
