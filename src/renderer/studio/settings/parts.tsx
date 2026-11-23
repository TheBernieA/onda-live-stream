import type { ReactNode } from 'react';

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children && (
        <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-ink-3">{children}</p>
      )}
    </header>
  );
}

export function Card({
  title,
  aside,
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-4 rounded-2xl border border-line bg-panel px-5 py-1">
      {title && (
        <div className="flex items-center justify-between border-b border-line py-3.5">
          <h2 className="text-[13px] font-semibold">{title}</h2>
          {aside}
        </div>
      )}
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}
