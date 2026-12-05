import { useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronDown, Columns2, Frame, MonitorPlay, Pause } from 'lucide-react';
import { MenuItem, MenuLabel, Popover } from '../components/Popover';
import { Button, IconButton } from '../components/Button';
import { stageContent } from '../scenes/liveView';
import { useSendLive } from '../scenes/useSendLive';
import { cn } from '../lib/cn';
import { outputSummary } from '../lib/outputSummary';
import { useUiStore, type StageKey } from '../state/ui';
import { QuickLooks } from './QuickLooks';
import { Picture } from './Picture';
import { usePlacementDrag } from './usePlacementDrag';
import { usePrefsStore } from '../state/prefs';
import { previewPaused, useReliefStore } from '../state/relief';
import { useStudioStore } from '../state/studio';
import { Divider } from '../components/Divider';
import { MediaControls } from '../media/MediaControls';

/**
 * The picture. Normally one stage: what's live. In studio mode two: Preview, where the next
 * scene is prepared, and Live, with the transition between them. Both draw with Picture, as the
 * stream window does, so Live is what goes out.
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
          <Divider className="mx-1 bg-line" />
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
        <div className="flex min-h-0 flex-1 flex-col p-3">
          <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
            <Stage guides={guides} editable sceneId={live?.id ?? ''} stageKey="single" audible />
          </div>
          <MediaControls stageKey="single" />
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
  const { ahead, send: takeLive } = useSendLive();

  return (
    <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
      <div className="grid h-11 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="truncate text-center text-[12px] font-semibold">
          <span className="mr-1.5 text-preview">PREVIEW</span>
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
          </button>
          <TransitionMenu />
          {/* In the header row, beside the controls: never over the pictures. */}
          {ahead && (
            <span className="flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap text-live">
              <span className="size-1.5 rounded-full bg-live" />
              Not live yet
            </span>
          )}
        </div>
        <div className="truncate text-center text-[12px] font-semibold">
          <span className="mr-1.5 text-live">LIVE</span>
          <span className="text-ink-2">{live?.name}</span>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        <Pane stageKey="edit">
          <Stage
            guides={guides}
            editable
            sceneId={edit?.id ?? ''}
            caption={edit?.name}
            stageKey="edit"
          />
        </Pane>
        <Pane stageKey="live">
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

/** A picture, with the media controls for what plays on it underneath. */
function Pane({ children, stageKey }: { children: ReactNode; stageKey: StageKey }) {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">{children}</div>
      <MediaControls stageKey={stageKey} />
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
  // The computer can't keep up with the stream: Edit stops drawing (its cameras and effects
  // close) until the creator asks for it back. Live and the stream carry on.
  const paused = useReliefStore((s) => stageKey === 'edit' && previewPaused(s));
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
  /** While dragging: where the logo would land. */
  const { live: drag, onMove } = usePlacementDrag(logo, logo.aspect, stage, placeLogo);

  return (
    <div
      ref={stage}
      onPointerDown={() => select(null)}
      // Tally, as on a multiview: green around Preview, red around Live (studio mode).
      className={cn(
        'relative aspect-video overflow-hidden rounded-md bg-black shadow-[0_24px_60px_-28px_rgb(0_0_0/0.9)]',
        stageKey === 'edit'
          ? 'ring-2 ring-preview/70'
          : stageKey === 'live'
            ? 'ring-2 ring-live/70'
            : 'ring-1 ring-white/[0.08]',
      )}
      style={{ width: 'min(100cqw, calc(100cqh * 16 / 9))' }}
    >
      {paused ? (
        <PausedPicture />
      ) : (
        <Picture
          sceneId={sceneId}
          stageKey={stageKey}
          stage={stage}
          editable={editable}
          audible={audible}
          fadeMs={fadeMs}
          take={take}
          logoDrag={{ live: drag, onPointerDown: onMove }}
          under={empty && <EmptyPicture caption={caption} />}
          over={(guides || drag) && <Guides />}
        />
      )}
    </div>
  );
}

function PausedPicture() {
  const show = useReliefStore((s) => s.showPreviewAnyway);
  return (
    <div className="absolute inset-0 grid place-items-center p-[6cqw]">
      <div className="flex max-w-[34ch] flex-col items-center gap-2 text-center">
        <Pause size={20} className="text-white/60" />
        <div className="text-[clamp(12px,2.6cqw,15px)] font-semibold text-white/85">
          Preview paused to help the stream
        </div>
        <div className="text-[clamp(10px,1.7cqw,12px)] leading-relaxed text-white/45">
          This computer couldn’t keep up, so Onda stopped drawing Edit. Live and the stream carry
          on. You can still send scenes live.
        </div>
        <Button size="sm" className="mt-1" onClick={show}>
          Show preview
        </Button>
      </div>
    </div>
  );
}

function EmptyPicture({ caption }: { caption: string | undefined }) {
  return (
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
          Add a camera, media or text from the rail on the left
        </div>
      </div>
    </div>
  );
}

function Guides() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute inset-[5%] rounded-sm border border-dashed border-white/25" />
      <div className="absolute inset-[10%] rounded-sm border border-dashed border-white/12" />
      <div className="absolute top-0 left-1/2 h-full w-px bg-white/10" />
      <div className="absolute top-1/2 left-0 h-px w-full bg-white/10" />
    </div>
  );
}
