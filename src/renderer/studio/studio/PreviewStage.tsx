import { useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronDown, Columns2, Frame, MonitorPlay } from 'lucide-react';
import { MenuItem, MenuLabel, Popover } from '../components/Popover';
import { IconButton } from '../components/Button';
import { SceneBackdrop } from '../backgrounds/SceneBackdrop';
import { editIsAhead, stageContent } from '../scenes/liveView';
import { cn } from '../lib/cn';
import { useDrag } from '../lib/useDrag';
import { dropLogo, logoBox, type Box } from '../overlay/logoPlacement';
import { outputSummary } from '../lib/outputSummary';
import { useUiStore, type StageKey } from '../state/ui';
import { QuickLooks } from './QuickLooks';
import { CoverLayer } from '../cover/CoverLayer';
import { StageItems } from './StageItems';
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
      data-preview-area
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-(--radius-panel) surface"
    >
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
        <MonitorPlay size={15} className="text-ink-2" />
        <span className="text-[12.5px] font-semibold">
          {studioMode ? 'Preview / Live' : (live?.name ?? 'Scene')}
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
          <Stage guides={guides} editable sceneId={live?.id ?? ''} stageKey="single" audible />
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

/** Edit and Live side by side; the arrow that sends Edit live sits above, between their names. */
function EditLive({ guides }: { guides: boolean }) {
  const edit = useStudioStore((s) => s.scenes.find((x) => x.id === s.previewSceneId));
  const live = useStudioStore((s) => s.scenes.find((x) => x.id === s.activeSceneId));
  const transition = useStudioStore((s) => s.transition);
  const takeLive = useStudioStore((s) => s.takeLive);
  const ahead = useStudioStore(editIsAhead);

  return (
    <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
      <div className="grid h-11 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="truncate text-center text-[12px] font-semibold">
          <span className="mr-1.5 text-accent">PREVIEW</span>
          <span className="text-ink-2">{edit?.name}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={takeLive}
            disabled={!ahead}
            aria-label="Send Preview live"
            data-tip={ahead ? 'Send Preview live' : 'Live already shows what’s in Preview'}
            className={cn(
              'relative grid h-8 w-11 place-items-center rounded-lg border text-ink shadow-(--edge) transition disabled:opacity-35',
              ahead
                ? 'border-live/60 bg-live/20 hover:bg-live/35'
                : 'border-line-strong bg-white/[0.05]',
            )}
          >
            <ArrowRight size={17} />
            {ahead && (
              <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 text-[9.5px] font-medium whitespace-nowrap text-live">
                Changes not live yet
              </span>
            )}
          </button>
          <TransitionMenu />
        </div>
        <div className="truncate text-center text-[12px] font-semibold">
          <span className="mr-1.5 text-live">LIVE</span>
          <span className="text-ink-2">{live?.name}</span>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        <Pane>
          <Stage
            guides={guides}
            editable
            sceneId={edit?.id ?? ''}
            caption={edit?.name}
            stageKey="edit"
          />
        </Pane>
        <Pane>
          <Stage
            guides={guides}
            sceneId={live?.id ?? ''}
            caption={live?.name}
            fadeMs={transition.kind === 'fade' ? transition.ms : 0}
            stageKey="live"
            audible
          />
        </Pane>
      </div>
    </div>
  );
}

const FADES = [150, 300, 600, 1000] as const;

/** How Edit goes live: a cut, or a fade of a chosen length. */
function TransitionMenu() {
  const transition = useStudioStore((s) => s.transition);
  const setTransition = useStudioStore((s) => s.setTransition);
  const label = transition.kind === 'cut' ? 'Cut' : `Fade ${transition.ms} ms`;
  return (
    <Popover
      align="start"
      className="w-48"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={`Transition: ${label}`}
          className="flex h-8 items-center gap-1 rounded-lg px-2 text-[11.5px] text-ink-3 transition hover:bg-white/[0.05] hover:text-ink"
        >
          {label}
          <ChevronDown size={12} />
        </button>
      )}
    >
      {(close) => (
        <>
          <MenuLabel>Transition</MenuLabel>
          <MenuItem
            label="Cut"
            hint="Straight to the new scene"
            trailing={
              transition.kind === 'cut' ? <Check size={14} className="text-accent" /> : undefined
            }
            onSelect={() => {
              setTransition({ kind: 'cut' });
              close();
            }}
          />
          {FADES.map((ms) => (
            <MenuItem
              key={ms}
              label={`Fade · ${ms} ms`}
              trailing={
                transition.kind === 'fade' && transition.ms === ms ? (
                  <Check size={14} className="text-accent" />
                ) : undefined
              }
              onSelect={() => {
                setTransition({ kind: 'fade', ms });
                close();
              }}
            />
          ))}
        </>
      )}
    </Popover>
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
  /** Which picture this is (selection belongs to one). */
  stageKey: StageKey;
  /** Videos play their sound here (Live, or the only picture). */
  audible?: boolean;
}

function Stage({
  guides,
  editable = false,
  sceneId,
  caption,
  fadeMs = 0,
  stageKey,
  audible = false,
}: StageProps) {
  const isLive = stageKey === 'live';
  // The placeholder shows only on a truly empty picture: no background and nothing showing
  // (a hidden, i.e. switched-off, camera leaves its scene's background in view).
  const empty = useStudioStore((s) => {
    const c = stageContent(s, sceneId, isLive);
    return !c.background && !c.items?.some((i) => i.visible);
  });
  // Each send to Live plays the transition, even of the scene already live.
  const take = useStudioStore((s) => (isLive && s.live?.sceneId === sceneId ? s.live.take : 0));
  const select = useUiStore((s) => s.select);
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
      onPointerDown={() => select(null)}
      className="relative aspect-video overflow-hidden rounded-lg bg-black shadow-[0_30px_80px_-30px_rgb(0_0_0_/_0.9)] ring-1 ring-white/[0.06]"
      style={{ width: 'min(100cqw, calc(100cqh * 16 / 9))' }}
    >
      {/* Keyed by scene: a new scene on Live fades in over the transition's length. */}
      <div
        key={`${sceneId}:${take}`}
        className="absolute inset-0"
        style={fadeMs ? { animation: `stage-in ${fadeMs}ms ease-out both` } : undefined}
      >
        <SceneBackdrop sceneId={sceneId} live={isLive} />
        <div className={cn('absolute inset-0 grid place-items-center', !empty && 'hidden')}>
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
              Add a camera, media or text from the rail on the left
            </div>
          </div>
        </div>
      </div>

      <StageItems
        sceneId={sceneId}
        stage={stage}
        stageKey={stageKey}
        editable={editable}
        audible={audible}
      />

      {/* The cover hides what Live shows (the scene, not the logo) while it's on. */}
      {stageKey !== 'edit' && <CoverLayer />}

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
