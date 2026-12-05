import { create } from 'zustand';
import {
  pause as pauseAt,
  resume as resumeAt,
  seek as seekAt,
  startedAt,
  type Playback,
} from '../media/playback';
import type { StageKey } from './ui';

/**
 * Where each video on a picture is (play, pause, position), so the media controls under the
 * pictures can drive them. Two groups: 'out' is what goes out (Live, or the only picture),
 * sent to the stream window so the stream follows; 'edit' is Preview's, on this computer only.
 * A video with no entry just plays from when it appears.
 */
export type PlaybackGroup = 'out' | 'edit';
export type BarTarget = 'video' | 'track';

export const groupOf = (stage: StageKey): PlaybackGroup => (stage === 'edit' ? 'edit' : 'out');

interface PlaybackState {
  out: Record<string, Playback>;
  edit: Record<string, Playback>;
  /** Each video's length once known, by `${group}:${itemId}` (this window only). */
  durations: Record<string, number>;
  /** The video the media bar controls: the last one selected, while it's on a picture. */
  focused: string | null;
  focus: (itemId: string | null) => void;
  /** What the media bar shows when there's both a chosen video and a background track. */
  barTarget: BarTarget;
  setBarTarget: (target: BarTarget) => void;
  /** These videos are on the picture: add the new ones (playing from now), drop the rest. */
  ensure: (group: PlaybackGroup, itemIds: readonly string[], now?: number) => void;
  toggle: (group: PlaybackGroup, itemId: string, loop: boolean) => void;
  seek: (group: PlaybackGroup, itemId: string, seconds: number) => void;
  restart: (group: PlaybackGroup, itemId: string) => void;
  setDuration: (group: PlaybackGroup, itemId: string, seconds: number) => void;
}

/**
 * Preview's copy of an item is heard (on the monitoring device only, like a desk's cue) while
 * the media bar controls it and Live doesn't play the same item. Edit is otherwise silent.
 */
export const cued = (s: Pick<PlaybackState, 'focused' | 'out'>, itemId: string): boolean =>
  s.focused === itemId && !s.out[itemId];

export const durationKey = (group: PlaybackGroup, itemId: string): string => `${group}:${itemId}`;

export const usePlaybackStore = create<PlaybackState>()((set, get) => {
  const change = (group: PlaybackGroup, itemId: string, fn: (p: Playback) => Playback): void => {
    const p = get()[group][itemId];
    if (!p) return;
    set({ [group]: { ...get()[group], [itemId]: fn(p) } } as Partial<PlaybackState>);
  };
  const duration = (group: PlaybackGroup, itemId: string): number | null =>
    get().durations[durationKey(group, itemId)] ?? null;
  return {
    out: {},
    edit: {},
    durations: {},
    focused: null,
    focus: (focused) => {
      if (get().focused === focused) return;
      set(focused ? { focused, barTarget: 'video' } : { focused });
    },
    barTarget: 'video',
    setBarTarget: (barTarget) => set({ barTarget }),
    ensure: (group, itemIds, now = Date.now()) => {
      const have = get()[group];
      const want = new Set(itemIds);
      const keep = Object.keys(have).every((id) => want.has(id));
      const missing = itemIds.filter((id) => !have[id]);
      if (keep && !missing.length) return;
      const next: Record<string, Playback> = {};
      for (const id of itemIds) next[id] = have[id] ?? startedAt(now);
      set({ [group]: next } as Partial<PlaybackState>);
    },
    toggle: (group, itemId, loop) =>
      change(group, itemId, (p) =>
        p.playing
          ? pauseAt(p, Date.now(), duration(group, itemId), loop)
          : resumeAt(p, Date.now(), duration(group, itemId), loop),
      ),
    seek: (group, itemId, seconds) =>
      change(group, itemId, (p) => seekAt(p, seconds, Date.now(), duration(group, itemId))),
    restart: (group, itemId) =>
      change(group, itemId, (p) => ({ playing: p.playing, position: 0, at: Date.now() })),
    setDuration: (group, itemId, seconds) => {
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      const key = durationKey(group, itemId);
      if (get().durations[key] === seconds) return;
      set({ durations: { ...get().durations, [key]: seconds } });
    },
  };
});

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the stream feed among them), so reload the page instead.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
