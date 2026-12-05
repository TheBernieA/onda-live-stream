import type { ComponentType } from 'react';
import { MonitorSmartphone, QrCode, Webcam } from 'lucide-react';
import { AppleLogo } from '../components/AppleLogo';
import { Badge, FeatureBadge } from '../components/Badge';
import { PageHeader } from './parts';

interface Route {
  icon: ComponentType<{ size?: number; className?: string }>;
  title: string;
  where: string;
  steps: string[];
  status: 'ready' | 'soon';
  /** Which systems it's for ('any': every computer). */
  os: 'darwin' | 'win32' | 'any';
}

const ROUTES: Route[] = [
  {
    icon: AppleLogo,
    title: 'iPhone on a Mac: Continuity Camera',
    where: 'macOS 13 or later, iPhone XR or later on iOS 16 or later',
    steps: [
      'Sign in to the same Apple Account on both, with Wi-Fi and Bluetooth on.',
      'Mount the iPhone near the Mac, locked and still, rear cameras facing you.',
      'It appears in Onda as a camera, with no app to install.',
    ],
    status: 'ready',
    os: 'darwin',
  },
  {
    icon: MonitorSmartphone,
    title: 'Android on Windows: connected camera',
    where: 'Windows 11 with Phone Link, Android 9 or later',
    steps: [
      'Pair the phone in Phone Link, then open Settings › Bluetooth & devices › Mobile devices.',
      'Turn on “Use as a connected camera”.',
      'It appears in Onda as a camera.',
    ],
    status: 'ready',
    os: 'win32',
  },
  {
    icon: QrCode,
    title: 'Any phone: Onda phone link',
    where: 'iPhone or Android, over your Wi-Fi',
    steps: [
      'Scan a QR code in Onda with the phone’s camera app.',
      'The phone’s browser opens Onda’s camera page: pick the front or back camera.',
      'Its video and sound arrive as a source, with low delay over your local network.',
    ],
    status: 'soon',
    os: 'any',
  },
];

export function CamerasSection() {
  const here = window.onda.platform;
  // Routes for this computer first; the rest after.
  const routes = [...ROUTES].sort(
    (a, b) => Number(b.os === here || b.os === 'any') - Number(a.os === here || a.os === 'any'),
  );
  return (
    <>
      <PageHeader title="Cameras">
        Your webcam, a camera through a capture card, or your phone. Cameras are added to a scene
        from the Sources panel.
      </PageHeader>
      <div className="mb-6 flex items-center gap-4 rounded-2xl surface p-4">
        <span className="grid size-10 place-items-center rounded-xl bg-raised">
          <Webcam size={18} />
        </span>
        <div className="flex-1 text-[13px]">
          <div className="font-medium">Camera sources</div>
          <div className="text-xs text-ink-3">
            Webcams, capture cards and phones that show up as cameras.
          </div>
        </div>
        <FeatureBadge id="sources" />
      </div>
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-semibold">
        Use your phone as a camera <FeatureBadge id="phoneCamera" />
      </h2>
      <ul className="grid gap-3 md:grid-cols-3">
        {routes.map((r) => (
          <li key={r.title} className="flex flex-col rounded-2xl surface p-5">
            <div className="flex items-center justify-between">
              <span className="grid size-9 place-items-center rounded-xl bg-raised">
                <r.icon size={17} />
              </span>
              {r.status === 'soon' ? (
                <Badge>Soon</Badge>
              ) : r.os === here ? (
                <Badge tone="ok">This computer</Badge>
              ) : null}
            </div>
            <h3 className="mt-3 text-[13.5px] font-semibold">{r.title}</h3>
            <p className="mt-0.5 text-[11.5px] text-ink-3">{r.where}</p>
            <ol className="mt-3 flex flex-col gap-2">
              {r.steps.map((step, i) => (
                <li key={step} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-2">
                  <span className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full bg-white/[0.06] font-mono text-[10px] text-ink-3">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs leading-relaxed text-ink-3">
        Phone webcam apps (such as Camo, EpocCam or Iriun) install a camera driver on the computer,
        so they show up as cameras too.
      </p>
    </>
  );
}
