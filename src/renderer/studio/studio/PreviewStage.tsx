import { useRef, useState } from 'react';
import { Frame, MonitorPlay } from 'lucide-react';
import { IconButton } from '../components/Button';
import { cn } from '../lib/cn';
import { useDrag } from '../lib/useDrag';
import { dropLogo, logoBox, type Box } from '../overlay/logoPlacement';
import { usePrefsStore } from '../state/prefs';
import { useStudioStore } from '../state/studio';

/**
 * The picture. Until the scene compositor lands it shows the stage with the overlays creators
 * place on it (the logo), at the stream's 16:9 shape.
 */
export function PreviewStage() {
  const scene = useStudioStore((s) => s.scenes.find((x) => x.id === s.activeSceneId));
  const height = usePrefsStore((s) => s.quality.height);
  const fps = usePrefsStore((s) => s.quality.fps);
  const performance = usePrefsStore((s) => s.performance);
  const [guides, setGuides] = useState(false);

  return (
    <section
      aria-label="Preview"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-(--radius-panel) border border-line bg-panel"
    >
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
        <MonitorPlay size={15} className="text-ink-2" />
        <span className="text-[12.5px] font-semibold">{scene?.name ?? 'Scene'}</span>
        <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] font-medium text-ink-3 capitalize">
          {performance === 'custom'
            ? `${height}p${fps}`
            : `${performance === 'auto' ? 'Auto' : performance} quality`}
        </span>
        <div className="ml-auto">
          <IconButton
            icon={Frame}
            label={guides ? 'Hide safe areas' : 'Show safe areas'}
            size="sm"
            active={guides}
            onClick={() => setGuides((g) => !g)}
          />
        </div>
      </header>
      <div className="grid min-h-0 flex-1 place-items-center p-3 [container-type:size]">
        <Stage guides={guides} />
      </div>
    </section>
  );
}

function Stage({ guides }: { guides: boolean }) {
  const logo = useStudioStore((s) => s.logo);
  const placeLogo = useStudioStore((s) => s.placeLogo);
  const stage = useRef<HTMLDivElement>(null);
  const from = useRef<Box>({ x: 0, y: 0, w: 0, h: 0 });
  /** While dragging: where the logo would land. */
  const [drag, setDrag] = useState<ReturnType<typeof dropLogo> | null>(null);
  const landing = useRef(drag);

  const placement = drag ?? logo;
  const box = logoBox(placement, logo.aspect);

  const onPointerDown = useDrag(
    (dx, dy) => {
      const r = stage.current?.getBoundingClientRect();
      if (!r) return;
      landing.current = dropLogo(
        logo,
        logo.aspect,
        from.current.x + dx / r.width,
        from.current.y + dy / r.height,
      );
      setDrag(landing.current);
    },
    () => {
      from.current = logoBox(logo, logo.aspect);
    },
    () => {
      if (landing.current) placeLogo(landing.current);
      landing.current = null;
      setDrag(null);
    },
  );

  return (
    <div
      ref={stage}
      className="relative aspect-video overflow-hidden rounded-lg bg-black shadow-[0_30px_80px_-30px_rgb(0_0_0_/_0.9)] ring-1 ring-white/[0.06]"
      style={{ width: 'min(100cqw, calc(100cqh * 16 / 9))' }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_20%_10%,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_60%),radial-gradient(70%_60%_at_90%_100%,color-mix(in_oklab,var(--accent-2)_16%,transparent),transparent_60%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255_/_0.025)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255_/_0.025)_1px,transparent_1px)] bg-size-[6.25%_11.11%]" />
      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="text-[clamp(14px,2.4cqw,22px)] font-semibold tracking-tight text-white/80">
            Your picture appears here
          </div>
          <div className="mt-1 text-[clamp(11px,1.3cqw,13px)] text-white/40">
            Cameras, screens and media arrive with sources
          </div>
        </div>
      </div>

      {(guides || drag) && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-[5%] rounded-sm border border-dashed border-white/25" />
          <div className="absolute inset-[10%] rounded-sm border border-dashed border-white/12" />
          <div className="absolute top-0 left-1/2 h-full w-px bg-white/10" />
          <div className="absolute top-1/2 left-0 h-px w-full bg-white/10" />
        </div>
      )}

      {logo.src && logo.visible && (
        <div
          role="img"
          aria-label="Logo: drag to move"
          onPointerDown={onPointerDown}
          className={cn(
            'group absolute cursor-move touch-none',
            drag && 'outline-2 outline-offset-2',
            drag && (drag.anchor ? 'outline-accent' : 'outline-white/60'),
          )}
          style={{
            left: `${box.x * 100}%`,
            top: `${box.y * 100}%`,
            width: `${box.w * 100}%`,
            height: `${box.h * 100}%`,
            opacity: logo.opacity,
          }}
        >
          <img src={logo.src} alt="" draggable={false} className="size-full object-contain" />
          <span className="pointer-events-none absolute -inset-1 rounded-md border border-white/0 transition group-hover:border-white/50" />
          {drag?.anchor && (
            <span className="accent-gradient absolute -top-6 left-1/2 -translate-x-1/2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white">
              {drag.anchor.replace('-', ' ')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
