import { create } from 'zustand';
import type { StreamStatus } from '../contract';
import { useSessionStore } from './session';

export interface Relief {
  /**
   * This computer couldn't keep up with the stream this session: the studio eases off its own
   * work (the Edit preview pauses, camera effects on the studio's pictures run at half rate) so
   * the stream gets the computer. Viewers see no change. Lasts until the session ends.
   */
  active: boolean;
  /** The creator asked for the Edit preview back anyway. */
  showPreview: boolean;
}

const OFF: Relief = { active: false, showPreview: false };

/** Relief after a status: on at the first "can't keep up", off when the session ends. */
export function reliefAfter(prev: Relief, status: StreamStatus | null): Relief {
  if (!status || status.state === 'idle') return prev.active || prev.showPreview ? OFF : prev;
  if (status.advice === 'computer' && !prev.active) return { ...prev, active: true };
  return prev;
}

interface ReliefState extends Relief {
  showPreviewAnyway: () => void;
}

export const useReliefStore = create<ReliefState>()((set) => ({
  ...OFF,
  showPreviewAnyway: () => set({ showPreview: true }),
}));

/** The Edit preview is paused to help the stream. */
export const previewPaused = (s: Relief): boolean => s.active && !s.showPreview;

/** Follow the session (App does, for the page's life; the stream window never does). */
export function followRelief(): () => void {
  return useSessionStore.subscribe((s) => {
    const prev = useReliefStore.getState();
    const next = reliefAfter(prev, s.status);
    if (next !== prev) useReliefStore.setState(next);
  });
}
