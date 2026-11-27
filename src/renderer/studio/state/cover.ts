import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  coverWithoutMedia,
  CoverSettingsSchema,
  DEFAULT_COVER,
  micsToMute,
  type CoverSettings,
} from '../cover/cover';
import { persisted } from '../lib/persisted';
import { useMixerStore } from './mixer';

interface CoverState extends CoverSettings {
  /** Live is covered right now (never saved: Onda always opens uncovered). */
  on: boolean;
  /** When the countdown reaches 0:00 (ms since the epoch), if there is one. */
  endsAt: number | null;
  toggle: () => void;
  setCover: (patch: Partial<CoverSettings>) => void;
  /** A file left Media: the cover stops using it. */
  forgetMedia: (mediaId: string) => void;
}

export const useCoverStore = create<CoverState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_COVER,
      on: false,
      endsAt: null,
      toggle: () => {
        const s = get();
        const mixer = useMixerStore.getState();
        if (s.on) {
          // Lift: the microphones the cover muted come back (ones muted since stay muted).
          for (const id of s.muted) mixer.update(id, { muted: false });
          set({ on: false, endsAt: null, muted: [] });
          return;
        }
        const muted = s.muteMics ? micsToMute(mixer.channels) : [];
        for (const id of muted) mixer.update(id, { muted: true });
        set({
          on: true,
          endsAt: s.countdown ? Date.now() + s.countdown * 60_000 : null,
          muted,
        });
      },
      setCover: (patch) => set(patch),
      forgetMedia: (mediaId) => set((s) => coverWithoutMedia(s, mediaId)),
    }),
    persisted<CoverState, typeof CoverSettingsSchema>(
      'cover',
      CoverSettingsSchema,
      (s) => ({
        image: s.image,
        title: s.title,
        subtitle: s.subtitle,
        countdown: s.countdown,
        musicId: s.musicId,
        volume: s.volume,
        fadeMs: s.fadeMs,
        muteMics: s.muteMics,
        muted: s.muted,
      }),
      // Onda opens uncovered: microphones a cover muted when Onda last closed come back on.
      (saved) => {
        const mixer = useMixerStore.getState();
        for (const id of saved.muted) mixer.update(id, { muted: false });
        return { ...saved, muted: [] };
      },
    ),
  ),
);

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
