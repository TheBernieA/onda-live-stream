import { type ReactNode } from 'react';
import { SectionLabel } from '../components/SectionLabel';

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <SectionLabel>{title}</SectionLabel>
        <span className="h-px flex-1 bg-line" />
      </div>
      {children}
    </section>
  );
}
