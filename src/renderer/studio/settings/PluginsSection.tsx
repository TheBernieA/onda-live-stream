import { Ban, Download } from 'lucide-react';
import { Badge, FeatureBadge, StatusBadge } from '../components/Badge';
import { Button } from '../components/Button';
import type { FeatureStatus } from '../features';
import { Card, PageHeader } from './parts';
import { Row } from '../components/Field';

const COMPATIBLE: { title: string; body: string; status: FeatureStatus }[] = [
  {
    title: 'Browser overlays and widgets',
    body: 'Alerts, goals and chat widgets from StreamElements, Streamlabs and others: any URL you’d use as an OBS browser source.',
    status: 'soon',
  },
  {
    title: 'obs-websocket remote control',
    body: 'Stream Deck, Touch Portal, Bitfocus Companion and phone remotes that speak OBS’s remote-control protocol.',
    status: 'soon',
  },
  {
    title: 'Import OBS scene collections',
    body: 'Bring your scenes and sources over from an OBS export.',
    status: 'soon',
  },
  {
    title: 'LUTs',
    body: 'Colour grading with .cube LUT files, on cameras and scenes.',
    status: 'soon',
  },
  {
    title: 'Onda plugins',
    body: 'Add-ons built for Onda on web technology, sandboxed so they can’t harm your computer, installed from a catalogue.',
    status: 'soon',
  },
];

/** Popular OBS plugins and what covers the same need in Onda. */
const EQUIVALENTS: { plugin: string; onda: string; status: FeatureStatus | 'built-in' }[] = [
  { plugin: 'DistroAV (NDI)', onda: 'NDI output, built into Onda’s engine', status: 'preview' },
  { plugin: 'Aitum Vertical', onda: 'Vertical output', status: 'soon' },
  {
    plugin: 'Move Transition',
    onda: 'Studio mode transitions (cut and fade now, more to come)',
    status: 'preview',
  },
  { plugin: 'Advanced Scene Switcher', onda: 'Automation', status: 'soon' },
  { plugin: 'Background Removal', onda: 'Green screen and backgrounds', status: 'soon' },
  { plugin: 'Source Record', onda: 'Separate high-quality recording', status: 'soon' },
  { plugin: 'Multiple RTMP outputs', onda: 'Multistream, built in', status: 'built-in' },
  { plugin: 'obs-websocket', onda: 'Compatible remote control', status: 'soon' },
];

export function PluginsSection() {
  return (
    <>
      <div className="flex items-start justify-between gap-6">
        <PageHeader title="Plugins">
          Extend Onda with overlays, remote controls and add-ons.
        </PageHeader>
        <Button icon={Download} disabled>
          Install plugin…
        </Button>
      </div>
      <Card title="Works with Onda" aside={<FeatureBadge id="plugins" />}>
        {COMPATIBLE.map((c) => (
          <Row key={c.title} label={c.title} hint={c.body}>
            <StatusBadge status={c.status} />
          </Row>
        ))}
      </Card>
      <Card
        title={
          <span className="flex items-center gap-2">
            <Ban size={15} className="text-ink-3" /> OBS plugins
          </span>
        }
      >
        <p className="py-4 text-[12.5px] leading-relaxed text-ink-3">
          OBS plugins are programs compiled for OBS’s own engine (libobs) and load only inside OBS.
          Onda has its own engine, so it can’t run them. Most popular plugins cover something Onda
          builds in or plans:
        </p>
        {EQUIVALENTS.map((e) => (
          <Row key={e.plugin} label={e.plugin} hint={e.onda}>
            {e.status === 'built-in' ? (
              <Badge tone="ok">Built in</Badge>
            ) : (
              <StatusBadge status={e.status} />
            )}
          </Row>
        ))}
      </Card>
    </>
  );
}
