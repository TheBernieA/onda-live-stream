import { create } from 'zustand';
import type { StreamStatus } from '../contract';
import { setFrameStride } from '../effects/frameStride';
import { useSessionStore } from './session';

export interface Relief {
  /**
   * This computer couldn't keep up with the stream this session: the studio eases off its own
   * work (the Edit preview pauses, camera effects on the studio's pictures run at half rate) so
   * the stream gets the computer. Viewers see no change. Main decides (status.easeOff,
   * engine/recovery.ts): on at the warning, off after 30 s of keeping up, for good after a
   * second struggle in the session.
   */
  active: boolean;
  /** The creator asked for the Edit preview back anyway. */
  showPreview: boolean;
}

const OFF: Relief = { active: false, showPreview: false };

/** Relief after a status: as main says; "Show preview" is forgotten when relief ends. */
export function reliefAfter(prev: Relief, status: StreamStatus | null): Relief {
  const on = Boolean(status && status.state !== 'idle' && status.easeOff);
  if (on) return prev.active ? prev : { ...prev, active: true };
  return prev.active || prev.showPreview ? OFF : prev;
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
    if (next === prev) return;
    useReliefStore.setState(next);
    setFrameStride(next.active ? 2 : 1);
  });
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
