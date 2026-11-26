import { create } from 'zustand';

/** Background audio: one track at a time, under everything else. */
interface PlayerState {
  mediaId: string | null;
  playing: boolean;
  loop: boolean;
  /** 0–1. */
  volume: number;
  play: (mediaId: string) => void;
  toggle: () => void;
  stop: () => void;
  setLoop: (loop: boolean) => void;
  setVolume: (volume: number) => void;
}

export const usePlayerStore = create<PlayerState>()((set) => ({
  mediaId: null,
  playing: false,
  loop: true,
  volume: 0.6,
  play: (mediaId) =>
    set((s) => (s.mediaId === mediaId ? { playing: !s.playing } : { mediaId, playing: true })),
  toggle: () => set((s) => ({ playing: s.mediaId !== null && !s.playing })),
  stop: () => set({ mediaId: null, playing: false }),
  setLoop: (loop) => set({ loop }),
  setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)) }),
}));
