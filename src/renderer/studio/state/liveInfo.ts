import { create } from 'zustand';
import type { LiveInfoResult } from '../contract';
import { PLATFORMS } from '../platforms/platforms';
import { useStudioStore } from './studio';

interface LiveInfoState {
  applying: boolean;
  /** The last apply's outcome per account (null before any). */
  results: LiveInfoResult[] | null;
  /** Put the stream info on every connected channel (`justLive`: wait for YouTube's broadcast). */
  apply: (justLive?: boolean) => Promise<LiveInfoResult[]>;
}

/** Is any turned-on channel set to take the stream info through a sign-in Onda has? */
export function wantsLiveInfo(): boolean {
  return useStudioStore
    .getState()
    .destinations.some(
      (d) => d.enabled && d.syncTitle && PLATFORMS[d.platform].info.signIn === 'youtube',
    );
}

/** Applying the stream's title, description and thumbnail to the channels (main does the calls). */
export const useLiveInfoStore = create<LiveInfoState>()((set) => ({
  applying: false,
  results: null,
  apply: async (justLive = false) => {
    if (!wantsLiveInfo()) return [];
    const { title, description, thumbnailId } = useStudioStore.getState();
    set({ applying: true });
    const results =
      (await window.onda.liveInfo
        .apply({ title, description, thumbnailId }, justLive)
        .catch(() => null)) ?? [];
    set({ applying: false, results });
    return results;
  },
}));
