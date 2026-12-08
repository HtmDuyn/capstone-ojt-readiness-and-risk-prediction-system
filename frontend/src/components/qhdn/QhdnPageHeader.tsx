export function QhdnPageHeader({ title, description }: { title: string; description: string }) {
  return <header className="rounded-2xl bg-[var(--ojt-banner)] px-4 py-5 text-[var(--ojt-surface)] [background-image:var(--ojt-banner-wash)] sm:px-7 sm:py-6">
    <h1 className="min-w-0 text-balance break-words text-[1.625rem] font-semibold leading-[1.2] sm:text-[2rem]">{title}</h1>
    <p className="mt-2.5 max-w-[65ch] text-sm leading-[1.55] text-[var(--ojt-banner-text)]">{description}</p>
  </header>;
}
