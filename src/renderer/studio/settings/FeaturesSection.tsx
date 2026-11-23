import { StatusBadge } from '../components/Badge';
import { FEATURES, STATUS_LABEL, type Feature, type FeatureStatus } from '../features';
import { PageHeader } from './parts';

const ORDER: FeatureStatus[] = ['available', 'preview', 'soon'];
const ALL: Feature[] = Object.values(FEATURES);

export function FeaturesSection() {
  return (
    <>
      <PageHeader title="Features">
        Everything Onda does, and what’s on the way.{' '}
        {ALL.filter((f) => f.status === 'available').length} available,{' '}
        {ALL.filter((f) => f.status === 'preview').length} in preview,{' '}
        {ALL.filter((f) => f.status === 'soon').length} coming soon.
      </PageHeader>
      {ORDER.map((status) => (
        <section key={status} className="mb-8">
          <h2 className="mb-3 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
            {STATUS_LABEL[status]}
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {ALL.filter((f) => f.status === status).map((f) => (
              <li
                key={f.title}
                className="flex gap-3.5 rounded-2xl border border-line bg-panel p-4"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-raised">
                  <f.icon size={17} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold">{f.title}</span>
                    <StatusBadge status={f.status} />
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink-3">{f.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
