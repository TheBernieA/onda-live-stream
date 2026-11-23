import { useState } from 'react';
import { ArrowRight, CameraOff, Smartphone, Webcam } from 'lucide-react';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { DEFAULT_EFFECT } from '../effects/effect';
import { Segmented } from '../components/Segmented';
import { StreamVideo } from '../components/StreamVideo';
import { Switch } from '../components/Switch';
import {
  CAMERA_QUALITIES,
  describeCameraProblem,
  useCamera,
  type CameraQuality,
} from '../lib/cameraPool';
import { cn } from '../lib/cn';
import { requestCameraAccess, useCameras, type AccessResult } from '../lib/devices';
import { PlaceButtons } from '../scenes/PlaceButtons';
import { freeCorner, type CameraSceneItem } from '../scenes/sceneItems';
import { usePlaceItem, type PlaceTarget } from '../scenes/usePlaceItem';
import { usePrefsStore } from '../state/prefs';
import { useUiStore } from '../state/ui';
import { DrawerFrame } from './Drawer';

const QUALITY_LABEL: Record<CameraQuality, string> = {
  '720p': '720p',
  '1080p': '1080p',
  '4k': '4K',
};

/** Cameras: pick one, see it, choose its quality and mirroring, then preview it or send it live. */
export function CameraPanel() {
  const { devices, refresh } = useCameras();
  const [access, setAccess] = useState<AccessResult | null>(null);

  const ask = async (): Promise<void> => {
    setAccess(await requestCameraAccess());
    refresh();
  };

  return (
    <DrawerFrame title="Cameras">
      {!devices ? null : devices.cameras.length === 0 ? (
        <NoCamera />
      ) : !devices.named ? (
        <EmptyState
          icon={Webcam}
          title="Let Onda use your cameras"
          actions={
            <Button size="sm" variant="primary" onClick={() => void ask()}>
              Allow camera access
            </Button>
          }
        >
          {access === 'denied'
            ? describeCameraProblem('denied').body
            : 'Your system asks once. Onda only opens a camera while it’s on screen.'}
        </EmptyState>
      ) : (
        <Chooser cameras={devices.cameras} />
      )}
    </DrawerFrame>
  );
}

function Chooser({ cameras }: { cameras: MediaDeviceInfo[] }) {
  const prefs = usePrefsStore((s) => s.camera);
  const setPrefs = usePrefsStore((s) => s.setCamera);
  const place = usePlaceItem();
  const chosen = cameras.find((c) => c.deviceId === prefs.deviceId) ?? cameras[0];
  const { stream, problem } = useCamera(chosen?.deviceId ?? null, prefs.quality);
  const [aspect, setAspect] = useState(9 / 16);

  const add = (to: PlaceTarget): void => {
    if (!chosen) return;
    place(to, (inScene) => {
      // The first picture in a scene fills it; later ones go to a free corner.
      const first = !inScene.some((i) => i.type !== 'text');
      const item: CameraSceneItem = {
        id: crypto.randomUUID(),
        type: 'camera',
        deviceId: chosen.deviceId,
        name: chosen.label || 'Camera',
        quality: prefs.quality,
        mirror: prefs.mirror,
        aspect,
        effect: DEFAULT_EFFECT,
        visible: true,
        placement: first
          ? { anchor: 'center', x: 0, y: 0, size: 1, margin: 0 }
          : { anchor: freeCorner(inScene), x: 0, y: 0, size: 0.32, margin: 0.025 },
      };
      return item;
    });
  };

  return (
    <div className="flex flex-col gap-4 p-3">
      <div className="relative aspect-video overflow-hidden rounded-xl border border-line bg-black">
        {stream ? (
          <StreamVideo stream={stream} mirror={prefs.mirror} onAspect={setAspect} />
        ) : problem ? (
          <Problem problem={problem} />
        ) : null}
      </div>

      <section className="flex flex-col gap-1.5">
        <Label>Camera</Label>
        <ul role="radiogroup" aria-label="Camera" className="flex flex-col gap-0.5">
          {cameras.map((c) => {
            const on = c.deviceId === chosen?.deviceId;
            return (
              <li key={c.deviceId}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPrefs({ deviceId: c.deviceId })}
                  className={cn(
                    'flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[12.5px] transition',
                    on
                      ? 'bg-white/[0.08] text-ink shadow-(--edge)'
                      : 'text-ink-2 hover:bg-white/[0.04]',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-3.5 place-items-center rounded-full border',
                      on ? 'border-accent' : 'border-line-strong',
                    )}
                  >
                    {on && <span className="size-1.5 rounded-full bg-accent" />}
                  </span>
                  <span className="truncate">{c.label || 'Camera'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-1.5">
        <Label>Quality</Label>
        <Segmented
          label="Quality"
          size="sm"
          value={prefs.quality}
          onChange={(quality) => setPrefs({ quality })}
          options={CAMERA_QUALITIES.map((q) => ({ value: q, label: QUALITY_LABEL[q] }))}
        />
        <p className="text-[11px] text-ink-3">
          The camera sends the closest size it has. Higher costs more of this computer.
        </p>
      </section>

      <div className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5">
        <div>
          <div className="text-[12.5px] font-medium">Mirror</div>
          <div className="text-[11px] text-ink-3">Flip it, as you see yourself in a mirror.</div>
        </div>
        <Switch checked={prefs.mirror} label="Mirror" onChange={(mirror) => setPrefs({ mirror })} />
      </div>

      <PlaceButtons onPlace={add} disabled={!stream} />
      <PhoneTip />
    </div>
  );
}

function Problem({ problem }: { problem: Parameters<typeof describeCameraProblem>[0] }) {
  const { title, body } = describeCameraProblem(problem);
  return (
    <div className="flex size-full flex-col items-center justify-center gap-1 px-6 text-center">
      <CameraOff size={20} className="mb-1 text-ink-3" />
      <div className="text-[12.5px] font-medium">{title}</div>
      <div className="text-[11px] leading-relaxed text-ink-3">{body}</div>
    </div>
  );
}

function NoCamera() {
  return (
    <EmptyState icon={CameraOff} title="No camera found">
      Plug in a webcam or capture card, or use your phone as a camera.
      <PhoneTip />
    </EmptyState>
  );
}

/** Phones: the setup lives in Settings › Cameras. */
function PhoneTip() {
  const openSettings = useUiStore((s) => s.openSettings);
  return (
    <button
      type="button"
      onClick={() => openSettings('cameras')}
      className="mt-1 flex items-center gap-2 self-center text-[11.5px] text-accent hover:underline"
    >
      <Smartphone size={13} /> Use your phone as a camera <ArrowRight size={12} />
    </button>
  );
}

const Label = ({ children }: { children: string }) => (
  <h3 className="px-0.5 text-[10.5px] font-semibold tracking-[0.1em] text-ink-3 uppercase">
    {children}
  </h3>
);
