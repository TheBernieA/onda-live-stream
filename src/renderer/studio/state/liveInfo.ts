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
function liveInfoDestinations(): { youtube: string[]; facebook: { id: string; pageId: string }[] } {
  const on = useStudioStore.getState().destinations.filter((d) => d.enabled && d.syncTitle);
  return {
    youtube: on.filter((d) => PLATFORMS[d.platform].info.signIn === 'youtube').map((d) => d.id),
    // Facebook: the ones going live on a Page (a pasted key has no live video Onda can reach).
    facebook: on.flatMap((d) =>
      d.platform === 'facebook' && d.page ? [{ id: d.id, pageId: d.page.id }] : [],
    ),
  };
}

/** Applying the stream's title, description and thumbnail to the channels (main does the calls). */
export const useLiveInfoStore = create<LiveInfoState>()((set) => ({
  applying: false,
  results: null,
  apply: async (justLive = false) => {
    const { youtube, facebook } = liveInfoDestinations();
    if (!youtube.length && !facebook.length) return [];
    const { title, description, thumbnailId } = useStudioStore.getState();
    set({ applying: true });
    const results =
      (await window.onda.liveInfo
        .apply({ title, description, thumbnailId }, youtube, justLive, facebook)
        .catch(() => null)) ?? [];
    set({ applying: false, results });
    return results;
  },
}));

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
