import { useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowRight, Ban, Copy, Webcam } from 'lucide-react';
import { Button } from '../components/Button';
import { Segmented } from '../components/Segmented';
import { Slider } from '../components/Slider';
import {
  DEFAULT_EFFECT,
  EFFECT_MODES,
  KEY_PRESETS,
  needsSegmentation,
  type CameraEffect,
  type EffectMode,
} from '../effects/effect';
import { loadSegmenter, segmenterStatus, type SegmenterStatus } from '../effects/segmenter';
import { cn } from '../lib/cn';
import type { CameraSceneItem } from '../scenes/sceneItems';
import { useSendLive } from '../scenes/useSendLive';
import { sceneFor } from '../scenes/sceneModel';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import type { MediaItem } from '../contract';
import { useMediaItems } from '../state/media';
import { autoEffects } from './autoEffect';
import { BackgroundGrid } from './BackgroundGrid';
import { BackgroundView } from './BackgroundView';
import { BACKGROUND_PRESETS } from './presets';
import { NO_BACKGROUND, type SceneBackground } from './sceneBackground';
import { percent } from '../lib/format';
import { NO_ITEMS } from '../scenes/sceneItems';

/**
 * Backgrounds, as one decision ("put me in this room"): what's on now at the top, what happens
 * behind you (off, blur, remove, green screen), then the pictures by tab. Picking a picture while
 * no camera has an effect removes the background behind the cameras (`autoEffects`), with Undo.
 * Works on the scene being edited. Used in the Background panel (beside the rail) and in
 * Settings › Logo & background.
 */
export function BackgroundOptions({
  sendLive = 'sticky',
}: {
  /**
   * Where "Send live" goes: pinned to the bottom of a panel (`sticky`), or as a row at the top
   * (`top`) on a scrolling page, where a sticky bar would float over the content.
   */
  sendLive?: 'sticky' | 'top';
}) {
  const sceneId = useStudioStore((s) => sceneFor(s, 'edit'));
  return (
    <div className="flex min-h-full flex-col">
      {sendLive === 'top' && <SendLive placement="top" />}
      <div className="flex flex-1 flex-col gap-5 p-3">
        <NowShowing sceneId={sceneId} />
        <CameraEffects sceneId={sceneId} />
        <SceneBackgroundPicker sceneId={sceneId} />
      </div>
      {sendLive === 'sticky' && <SendLive placement="sticky" />}
    </div>
  );
}

/**
 * In studio mode changes land in Edit; this sends them live from here, so the creator doesn't
 * have to close the panel to find the arrow.
 */
function SendLive({ placement }: { placement: 'sticky' | 'top' }) {
  const { studioMode, ahead, send: takeLive } = useSendLive();
  if (!studioMode) return null;
  return (
    <div
      className={cn(
        'flex items-center gap-2 px-3 py-2.5',
        placement === 'sticky'
          ? 'sticky bottom-0 border-t border-line bg-panel'
          : 'mx-3 mt-3 rounded-lg border border-line bg-raised',
      )}
    >
      <span className="flex-1 text-[11.5px] text-ink-3">
        {ahead ? 'Changes are in Preview, not live yet.' : 'Live shows what’s in Preview.'}
      </span>
      <Button size="sm" variant="live" icon={ArrowRight} disabled={!ahead} onClick={takeLive}>
        Send live
      </Button>
    </div>
  );
}

// ——— What's on now ——————————————————————————————————————————————————————————————

const STATUS: Record<EffectMode, string> = {
  none: 'Your camera as it is',
  blur: 'What’s behind you, blurred',
  remove: 'You, in front of it',
  chroma: 'Green screen keyed out',
};

/** The scene's background and what happens behind the camera, at a glance. */
function NowShowing({ sceneId }: { sceneId: string }) {
  const current = useStudioStore((s) => s.backgrounds[sceneId] ?? NO_BACKGROUND);
  const sceneName = useStudioStore((s) => s.scenes.find((x) => x.id === sceneId)?.name);
  const mode = useStudioStore(
    (s) =>
      (s.items[sceneId] ?? NO_ITEMS).find((i): i is CameraSceneItem => i.type === 'camera')?.effect
        .mode,
  );
  const allScenes = useStudioStore((s) => s.scenes);
  const setBackground = useStudioStore((s) => s.setBackground);
  const notify = useUiStore((s) => s.notify);
  const media = useMediaItems();

  return (
    <div className="flex items-center gap-3">
      <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-md bg-raised ring-1 ring-line">
        <BackgroundView
          bg={current}
          still
          fallback={
            <span className="grid size-full place-items-center">
              <Ban size={15} className="text-ink-3" />
            </span>
          }
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px] font-semibold">{backgroundName(current, media)}</p>
        <p className="truncate text-[11.5px] text-ink-3">
          {mode ? STATUS[mode] : 'No camera in this scene'}
        </p>
        <p className="mt-0.5 flex items-center gap-2 truncate text-[11px] text-ink-3">
          <span className="truncate">{sceneName ?? 'This scene'}</span>
          {allScenes.length > 1 && (
            <button
              type="button"
              data-tip="Give every scene this background (in Preview until sent live)"
              onClick={() => {
                setBackground(
                  allScenes.map((s) => s.id),
                  current,
                );
                notify({ tone: 'info', title: 'Background set on every scene' });
              }}
              className="flex shrink-0 items-center gap-1 hover:text-ink"
            >
              <Copy size={11} /> Use on all
            </button>
          )}
        </p>
      </div>
    </div>
  );
}

function backgroundName(bg: SceneBackground, media: readonly MediaItem[]): string {
  if (bg.kind === 'preset') return BACKGROUND_PRESETS.find((p) => p.id === bg.id)?.name ?? 'None';
  if (bg.kind === 'media') return media.find((m) => m.id === bg.mediaId)?.name ?? 'Your picture';
  return 'No background';
}

// ——— Scene background ———————————————————————————————————————————————————————————

function SceneBackgroundPicker({ sceneId }: { sceneId: string }) {
  const current = useStudioStore((s) => s.backgrounds[sceneId] ?? NO_BACKGROUND);
  const setBackground = useStudioStore((s) => s.setBackground);
  const updateItem = useStudioStore((s) => s.updateItem);
  const notify = useUiStore((s) => s.notify);

  const setModes = (modes: Record<string, EffectMode>): void => {
    const items = useStudioStore.getState().items[sceneId] ?? NO_ITEMS;
    for (const [id, mode] of Object.entries(modes)) {
      const cam = items.find((i): i is CameraSceneItem => i.id === id && i.type === 'camera');
      if (cam) updateItem(sceneId, id, { effect: { ...cam.effect, mode } });
    }
  };

  const choose = (bg: SceneBackground): void => {
    const cameras = (useStudioStore.getState().items[sceneId] ?? NO_ITEMS).filter(
      (i): i is CameraSceneItem => i.type === 'camera',
    );
    const changes = autoEffects(
      bg,
      cameras.map((c) => ({ id: c.id, mode: c.effect.mode })),
    );
    const before = Object.fromEntries(
      cameras.filter((c) => c.id in changes).map((c) => [c.id, c.effect.mode]),
    );
    setBackground([sceneId], bg);
    setModes(changes);
    if (bg.kind !== 'none' && Object.keys(changes).length > 0) {
      notify({
        tone: 'info',
        title: 'Background removed behind you',
        body: 'So the scene shows around you. Blur or green screen work too.',
        action: { label: 'Undo', run: () => setModes(before) },
      });
    }
  };

  return <BackgroundGrid value={current} onChange={choose} />;
}

// ——— Camera effects ——————————————————————————————————————————————————————————————

const MODE_LABEL: Record<EffectMode, string> = {
  none: 'None',
  blur: 'Blur',
  remove: 'Remove',
  chroma: 'Green',
};

const RESET_LABEL: Record<EffectMode, string> = {
  none: '',
  blur: 'blur',
  remove: 'edge',
  chroma: 'green screen',
};

const MODE_HINT: Record<EffectMode, string> = {
  none: 'Your camera as it is: it covers the background where it’s shown.',
  blur: 'Blurs what’s behind you; no green screen needed.',
  remove: 'Shows only you, over the scene background; no green screen needed.',
  chroma: 'Keys out a real green or blue screen; the scene background shows instead.',
};

function CameraEffects({ sceneId }: { sceneId: string }) {
  const items = useStudioStore((s) => s.items[sceneId] ?? NO_ITEMS);
  const cameras = items.filter((i): i is CameraSceneItem => i.type === 'camera');
  const selectedId = useUiStore((s) =>
    s.selected?.sceneId === sceneId ? s.selected.itemId : null,
  );
  const [chosenId, setChosenId] = useState<string | null>(null);
  const openDrawer = useUiStore((s) => s.openDrawer);
  // The camera selected on the stage, else the one picked here, else the first.
  const camera =
    cameras.find((c) => c.id === selectedId) ??
    cameras.find((c) => c.id === chosenId) ??
    cameras[0];

  return (
    <section className="flex flex-col gap-2.5">
      <Heading title="Behind you" />
      {!camera ? (
        <div className="flex items-center gap-3 rounded-lg border border-dashed border-line-strong px-3 py-2.5">
          <Webcam size={16} className="shrink-0 text-ink-3" />
          <span className="flex-1 text-[11.5px] text-ink-3">
            Add a camera to blur or remove what’s behind you.
          </span>
          <Button size="sm" onClick={() => openDrawer('cameras')}>
            Cameras
          </Button>
        </div>
      ) : (
        <>
          {cameras.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {cameras.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChosenId(c.id)}
                  className={cn(
                    'max-w-full truncate rounded-full border px-2 py-0.5 text-[11px] transition',
                    c.id === camera.id
                      ? 'border-accent/50 bg-accent/15 text-ink'
                      : 'border-line text-ink-3 hover:text-ink',
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
          <EffectControls key={camera.id} camera={camera} sceneId={sceneId} />
        </>
      )}
    </section>
  );
}

function EffectControls({ camera, sceneId }: { camera: CameraSceneItem; sceneId: string }) {
  const update = useStudioStore((s) => s.updateItem);
  const effect = camera.effect;
  const set = (patch: Partial<CameraEffect>): void =>
    update(sceneId, camera.id, { effect: { ...effect, ...patch } });
  const model = useSegmenterState(needsSegmentation(effect.mode));

  return (
    <div className="flex flex-col gap-3">
      <Segmented
        fill
        label="Behind you"
        size="sm"
        value={effect.mode}
        onChange={(mode) => set({ mode })}
        options={EFFECT_MODES.map((m) => ({ value: m, label: MODE_LABEL[m] }))}
      />
      <p className="text-[11.5px] leading-relaxed text-ink-3">
        {model === 'loading'
          ? 'Getting ready to find you in the picture…'
          : model === 'failed'
            ? 'This computer couldn’t start background detection. Try the green screen option.'
            : MODE_HINT[effect.mode]}
      </p>

      {effect.mode === 'blur' && (
        <>
          <Slider
            label="Strength"
            value={effect.blur}
            min={0}
            max={1}
            step={0.01}
            format={percent}
            onChange={(blur) => set({ blur })}
          />
          <Slider
            label="Edge softness"
            value={effect.edge}
            min={0}
            max={1}
            step={0.01}
            format={percent}
            onChange={(edge) => set({ edge })}
          />
        </>
      )}
      {effect.mode === 'remove' && (
        <Slider
          label="Edge softness"
          value={effect.edge}
          min={0}
          max={1}
          step={0.01}
          format={percent}
          onChange={(edge) => set({ edge })}
        />
      )}
      {effect.mode === 'chroma' && (
        <>
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-2">Screen colour</span>
            <span className="flex-1" />
            {KEY_PRESETS.map((k) => (
              <button
                key={k.color}
                type="button"
                aria-label={k.name}
                data-tip={k.name}
                aria-pressed={effect.key === k.color}
                onClick={() => set({ key: k.color })}
                className={cn(
                  'size-6 rounded-full ring-1 ring-white/15 transition',
                  effect.key === k.color && 'ring-2 ring-white',
                )}
                style={{ background: k.color }}
              />
            ))}
            <label
              data-tip="Another colour"
              className="relative grid size-6 cursor-pointer place-items-center overflow-hidden rounded-full ring-1 ring-white/15"
              style={{ background: effect.key }}
            >
              <input
                type="color"
                value={effect.key}
                aria-label="Screen colour"
                onChange={(e) => set({ key: e.target.value })}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
          </div>
          <Slider
            label="Similarity"
            value={effect.similarity}
            min={0}
            max={1}
            step={0.01}
            format={percent}
            onChange={(similarity) => set({ similarity })}
          />
          <Slider
            label="Smoothness"
            value={effect.smoothness}
            min={0}
            max={1}
            step={0.01}
            format={percent}
            onChange={(smoothness) => set({ smoothness })}
          />
          <Slider
            label="Spill reduction"
            value={effect.spill}
            min={0}
            max={1}
            step={0.01}
            format={percent}
            onChange={(spill) => set({ spill })}
          />
          <p className="text-[11px] leading-relaxed text-ink-3">
            Light the screen evenly and stand a step away from it. Raise similarity until the screen
            disappears, then soften the edge.
          </p>
        </>
      )}
      {effect.mode !== 'none' && (
        <button
          type="button"
          onClick={() => set({ ...DEFAULT_EFFECT, mode: effect.mode })}
          className="self-start text-[11px] text-ink-3 hover:text-ink"
        >
          Reset {RESET_LABEL[effect.mode]} settings
        </button>
      )}
    </div>
  );
}

/** Starts loading the person-detection model when it's needed, and says how that's going. */
function useSegmenterState(needed: boolean): SegmenterStatus {
  useEffect(() => {
    if (needed) loadSegmenter().catch(() => undefined);
  }, [needed]);
  const status = useSyncExternalStore(segmenterStatus.subscribe, segmenterStatus.get);
  return needed ? status : 'idle';
}

function Heading({ title }: { title: string }) {
  return <h3 className="text-[12.5px] font-semibold">{title}</h3>;
}
