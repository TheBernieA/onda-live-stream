import { useEffect } from 'react';
import { create } from 'zustand';
import type { MediaItem } from '../contract';
import { useCoverStore } from './cover';
import { useStudioStore } from './studio';
import { useUiStore } from './ui';
import { usePlayerStore } from './player';

/** The media library as main has it (main keeps the files; this is the list). */
interface MediaState {
  items: MediaItem[];
  loaded: boolean;
  load: () => Promise<void>;
  /**
   * Reads the library again (a file this page doesn't know yet: the stream window loads the list
   * once and lives for the whole session, so a file imported mid-stream was missing there).
   */
  refresh: () => Promise<void>;
  /** The system's file picker; what it added. */
  pick: () => Promise<MediaItem[]>;
  /** Files dropped on the page. */
  addFiles: (files: File[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

const merge = (have: MediaItem[], added: MediaItem[]): MediaItem[] => [
  ...have,
  ...added.filter((a) => !have.some((h) => h.id === a.id)),
];

/** The media library, loaded from main the first time something shows it. */
export function useMediaItems(): MediaItem[] {
  const items = useMediaStore((s) => s.items);
  const load = useMediaStore((s) => s.load);
  useEffect(() => {
    void load();
  }, [load]);
  return items;
}

/** Bumped by every change to the library, so a list read while one happened is read again. */
let version = 0;

/** A reload in flight (one at a time). */
let refreshing: Promise<void> | null = null;

export const useMediaStore = create<MediaState>()((set, get) => {
  const took = (added: MediaItem[] | null, offered: number): void => {
    if (added) set((s) => ({ items: merge(s.items, added) }));
    const skipped = offered - (added?.length ?? 0);
    if (offered > 0 && skipped > 0) {
      useUiStore.getState().notify({
        tone: 'error',
        title: `${skipped} file${skipped > 1 ? 's' : ''} not added`,
        body: 'Onda takes MP4, MOV and WebM video; MP3, M4A, WAV, OGG and FLAC audio; PNG, JPEG, GIF and WebP pictures.',
      });
    }
  };
  return {
    items: [],
    loaded: false,
    load: async () => {
      if (get().loaded) return;
      const at = version;
      let items = await window.onda.media.list();
      // Added to or removed from meanwhile: this list may be out of date.
      if (at !== version) items = await window.onda.media.list();
      set({ items: items ?? [], loaded: true });
    },
    refresh: async () => {
      refreshing ??= window.onda.media
        .list()
        .then((items) => set({ items: items ?? get().items, loaded: true }))
        .finally(() => {
          refreshing = null;
        });
      return refreshing;
    },
    pick: async () => {
      const added = (await window.onda.media.pick()) ?? [];
      version++;
      set((s) => ({ items: merge(s.items, added) }));
      return added;
    },
    addFiles: async (files) => {
      const added = await window.onda.media.add(files);
      version++;
      took(added, files.length);
    },
    remove: async (id) => {
      await window.onda.media.remove(id);
      version++;
      set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
      useStudioStore.getState().removeMedia(id);
      useCoverStore.getState().forgetMedia(id);
      if (usePlayerStore.getState().mediaId === id) usePlayerStore.getState().stop();
    },
  };
});

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
