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

/** The turned-on destinations set to take the stream info through a sign-in Onda has. */
export function liveInfoDestinations(): string[] {
  return useStudioStore
    .getState()
    .destinations.filter(
      (d) => d.enabled && d.syncTitle && PLATFORMS[d.platform].info.signIn === 'youtube',
    )
    .map((d) => d.id);
}

export const wantsLiveInfo = (): boolean => liveInfoDestinations().length > 0;

/** Applying the stream's title, description and thumbnail to the channels (main does the calls). */
export const useLiveInfoStore = create<LiveInfoState>()((set) => ({
  applying: false,
  results: null,
  apply: async (justLive = false) => {
    const destinations = liveInfoDestinations();
    if (!destinations.length) return [];
    const { title, description, thumbnailId } = useStudioStore.getState();
    set({ applying: true });
    const results =
      (await window.onda.liveInfo
        .apply({ title, description, thumbnailId }, destinations, justLive)
        .catch(() => null)) ?? [];
    set({ applying: false, results });
    return results;
  },
}));
