import { useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Columns2, Frame, MonitorPlay } from 'lucide-react';
import { IconButton } from '../components/Button';
import { Segmented } from '../components/Segmented';
import { cn } from '../lib/cn';
import { useDrag } from '../lib/useDrag';
import { dropLogo, logoBox, type Box } from '../overlay/logoPlacement';
import { outputSummary } from '../lib/outputSummary';
import { QuickLooks } from './QuickLooks';
import { usePrefsStore } from '../state/prefs';
import { useStudioStore } from '../state/studio';

/**
 * The picture. Normally one stage: what's live. In studio mode two: Edit, where the next scene
 * is prepared, and Live, with the transition between them. Until the scene compositor lands the
 * stages show the overlays creators place (the logo) at the stream's 16:9 shape.
 */
export function PreviewStage() {
  const studioMode = useStudioStore((s) => s.studioMode);
  const setStudioMode = useStudioStore((s) => s.setStudioMode);
  const live = useStudioStore((s) => s.scenes.find((x) => x.id === s.activeSceneId));
  const [guides, setGuides] = useState(false);

  return (
    <section
      aria-label="Preview"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-(--radius-panel) surface"
    >
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
        <MonitorPlay size={15} className="text-ink-2" />
        <span className="text-[12.5px] font-semibold">
          {studioMode ? 'Edit / Live' : (live?.name ?? 'Scene')}
        </span>
        <QualityChip />
        <div className="ml-auto flex items-center gap-1">
          <QuickLooks />
          <span className="mx-1 h-4 w-px bg-line" />
          <IconButton
            icon={Columns2}
            label={
              studioMode ? 'Leave studio mode' : 'Studio mode: prepare a scene before it goes live'
            }
            size="sm"
            active={studioMode}
            onClick={() => setStudioMode(!studioMode)}
          />
          <IconButton
            icon={Frame}
            label={guides ? 'Hide safe areas' : 'Show safe areas'}
            size="sm"
            active={guides}
            onClick={() => setGuides((g) => !g)}
          />
        </div>
      </header>
      {studioMode ? (
        <EditLive guides={guides} />
      ) : (
        <div className="grid min-h-0 flex-1 place-items-center p-3 [container-type:size]">
          <Stage guides={guides} editable sceneId={live?.id ?? ''} />
        </div>
      )}
    </section>
  );
}

function QualityChip() {
  const performance = usePrefsStore((s) => s.performance);
  const outputMode = usePrefsStore((s) => s.outputMode);
  const quality = usePrefsStore((s) => s.quality);
  const out = outputSummary({ performance, outputMode, quality });
  return (
    <span className="rounded-md border border-line bg-white/[0.03] px-1.5 py-px font-mono text-[10.5px] text-ink-3">
      {out.fps ? `${out.size} · ${out.fps}` : `${out.size} quality`}
    </span>
  );
}

/** Edit and Live side by side, the transition between them. */
function EditLive({ guides }: { guides: boolean }) {
  const edit = useStudioStore((s) => s.scenes.find((x) => x.id === s.previewSceneId));
  const live = useStudioStore((s) => s.scenes.find((x) => x.id === s.activeSceneId));
  const transition = useStudioStore((s) => s.transition);
  const setTransition = useStudioStore((s) => s.setTransition);
  const takeLive = useStudioStore((s) => s.takeLive);
  const same = edit?.id === live?.id;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 p-3">
        <Pane>
          <Stage
            guides={guides}
            editable
            sceneId={edit?.id ?? ''}
            caption={edit?.name}
            badge="edit"
          />
        </Pane>
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={takeLive}
            disabled={same}
            aria-label="Send Edit live"
            data-tip={
              same
                ? 'Edit and Live show the same scene'
                : `Send live (${transition.kind === 'cut' ? 'cut' : `fade ${transition.ms} ms`})`
            }
            className="no-drag grid size-11 place-items-center rounded-xl border border-line-strong bg-raised text-ink transition hover:border-live/60 hover:bg-live/15 hover:text-white disabled:opacity-35 disabled:hover:border-line-strong disabled:hover:bg-raised"
          >
            <ArrowRight size={19} />
          </button>
        </div>
        <Pane>
          <Stage
            guides={guides}
            sceneId={live?.id ?? ''}
            caption={live?.name}
            badge="live"
            fadeMs={transition.kind === 'fade' ? transition.ms : 0}
          />
        </Pane>
      </div>
      <div className="flex h-11 shrink-0 items-center justify-center gap-3 border-t border-line text-xs text-ink-3">
        Transition
        <Segmented
          label="Transition"
          size="sm"
          value={transition.kind}
          options={[
            { value: 'cut', label: 'Cut' },
            { value: 'fade', label: 'Fade' },
          ]}
          onChange={(kind) => setTransition({ kind })}
        />
        {transition.kind === 'fade' && (
          <Segmented
            label="Fade length"
            size="sm"
            value={transition.ms}
            options={[150, 300, 600, 1000].map((ms) => ({ value: ms, label: `${ms} ms` }))}
            onChange={(ms) => setTransition({ ms })}
          />
        )}
      </div>
    </div>
  );
}

function Pane({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-full min-h-0 min-w-0 place-items-center [container-type:size]">
      {children}
    </div>
  );
}

interface StageProps {
  guides: boolean;
  /** The logo can be dragged here (the stage being prepared, or the only one). */
  editable?: boolean;
  sceneId: string;
  /** The scene's name, shown on the stage in studio mode. */
  caption?: string | undefined;
  /** Fade in when the scene changes (Live, with a fade transition). */
  fadeMs?: number;
  /** EDIT or LIVE, in studio mode. */
  badge?: 'edit' | 'live';
}

function Stage({ guides, editable = false, sceneId, caption, fadeMs = 0, badge }: StageProps) {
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
      {/* Keyed by scene: a new scene on Live fades in over the transition's length. */}
      <div
        key={sceneId}
        className="absolute inset-0"
        style={fadeMs ? { animation: `stage-in ${fadeMs}ms ease-out both` } : undefined}
      >
        <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_20%_10%,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_60%),radial-gradient(70%_60%_at_90%_100%,color-mix(in_oklab,var(--accent-2)_16%,transparent),transparent_60%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255_/_0.025)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255_/_0.025)_1px,transparent_1px)] bg-size-[6.25%_11.11%]" />
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center text-center">
            <span className="mb-[3cqw] grid size-[clamp(28px,7cqw,52px)] place-items-center rounded-[28%] border border-white/10 bg-white/[0.04] shadow-[inset_0_1px_0_rgb(255_255_255_/_0.08)]">
              <svg viewBox="0 0 24 24" className="size-1/2 text-white/70" aria-hidden>
                <path
                  d="M3 14c2.5 0 2.5-5 5-5s2.5 7 5 7 2.5-9 5-9 2 4 3 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div className="text-[clamp(12px,3.2cqw,20px)] font-semibold tracking-tight text-white/85">
              {caption ?? 'Your picture appears here'}
            </div>
            <div className="mt-1 text-[clamp(10px,1.7cqw,12.5px)] text-white/40">
              Cameras, screens and media arrive with sources
            </div>
          </div>
        </div>
      </div>

      {badge && (
        <span
          className={cn(
            'absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white',
            badge === 'edit' ? 'bg-accent' : 'bg-live',
          )}
        >
          {badge === 'edit' ? 'EDIT' : 'LIVE'}
        </span>
      )}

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
          aria-label={editable ? 'Logo: drag to move' : 'Logo'}
          onPointerDown={editable ? onPointerDown : undefined}
          className={cn(
            'group absolute touch-none',
            editable && 'cursor-move',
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
          {editable && (
            <span className="pointer-events-none absolute -inset-1 rounded-md border border-white/0 transition group-hover:border-white/50" />
          )}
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
