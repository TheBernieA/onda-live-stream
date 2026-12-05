import { create } from 'zustand';
import {
  pause as pauseAt,
  resume as resumeAt,
  seek as seekAt,
  type Playback,
} from '../media/playback';

/**
 * Background audio: one track at a time, under everything else. Where it is (`playing`,
 * `position` at `at`; media/playback.ts) is sent to the stream window, so seeking or pausing in
 * the studio does the same on the stream.
 */
interface PlayerState extends Playback {
  mediaId: string | null;
  loop: boolean;
  /** 0–1. */
  volume: number;
  /** The track's length once known (this window only). */
  duration: number | null;
  play: (mediaId: string) => void;
  toggle: () => void;
  stop: () => void;
  seek: (seconds: number) => void;
  setLoop: (loop: boolean) => void;
  setVolume: (volume: number) => void;
  setDuration: (seconds: number) => void;
}

export const usePlayerStore = create<PlayerState>()((set, get) => {
  const now = (): number => Date.now();
  const toggled = (): Partial<PlayerState> => {
    const s = get();
    if (s.mediaId === null) return {};
    return s.playing
      ? pauseAt(s, now(), s.duration, s.loop)
      : resumeAt(s, now(), s.duration, s.loop);
  };
  return {
    mediaId: null,
    playing: false,
    position: 0,
    at: 0,
    loop: true,
    volume: 0.6,
    duration: null,
    play: (mediaId) =>
      set(
        get().mediaId === mediaId
          ? toggled()
          : { mediaId, playing: true, position: 0, at: now(), duration: null },
      ),
    toggle: () => set(toggled()),
    stop: () => set({ mediaId: null, playing: false, position: 0, at: now(), duration: null }),
    seek: (seconds) => {
      const s = get();
      if (s.mediaId !== null) set(seekAt(s, seconds, now(), s.duration));
    },
    setLoop: (loop) => set({ loop }),
    setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)) }),
    setDuration: (seconds) => {
      if (Number.isFinite(seconds) && seconds > 0 && get().duration !== seconds)
        set({ duration: seconds });
    },
  };
});

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
