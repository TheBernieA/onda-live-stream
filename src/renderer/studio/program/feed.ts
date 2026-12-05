import { captureLive } from '../scenes/liveView';
import { useCoverStore } from '../state/cover';
import { useMixerStore } from '../state/mixer';
import { usePlayerStore } from '../state/player';
import { useStudioStore } from '../state/studio';
import { useCameraViewsStore } from '../state/cameraViews';
import { usePlaybackStore } from '../state/playback';
import type { ProgramPart } from './programState';

/**
 * Keeps the stream window told what Live shows, the cover, the background track and the mixer:
 * each part is sent when it changes (compared by reference, so unrelated store changes, like
 * typing the title, send nothing). Returns the stop.
 */
export function startProgramFeed(send: (part: ProgramPart) => void): () => void {
  const parts: {
    read: () => unknown[];
    make: () => ProgramPart;
    subscribe: (fn: () => void) => () => void;
  }[] = [
    {
      // Live's content: its copy in studio mode (Edit's changes don't touch it, so they send
      // nothing), else the active scene as it is.
      read: () => {
        const s = useStudioStore.getState();
        return s.live
          ? [s.live, s.logo, s.transition]
          : [null, s.activeSceneId, s.items, s.backgrounds, s.logo, s.transition];
      },
      make: () => {
        const s = useStudioStore.getState();
        const { name, aspect, visible, opacity, anchor, x, y, size, margin } = s.logo;
        const logo = { name, aspect, visible, opacity, anchor, x, y, size, margin };
        return {
          part: 'live',
          live: s.live ?? captureLive(s.activeSceneId, s.items, s.backgrounds, 0),
          logo,
          fadeMs: s.transition.kind === 'fade' ? s.transition.ms : 0,
        };
      },
      subscribe: useStudioStore.subscribe,
    },
    {
      // The logo's picture only when it changes: not with every slider step of its opacity or
      // size (that sent up to 2 MB through main many times a second).
      read: () => [useStudioStore.getState().logo.src],
      make: () => ({ part: 'logoImage', src: useStudioStore.getState().logo.src }),
      subscribe: useStudioStore.subscribe,
    },
    {
      read: () => {
        const c = useCoverStore.getState();
        return [
          c.on,
          c.endsAt,
          c.image,
          c.title,
          c.subtitle,
          c.countdown,
          c.musicId,
          c.volume,
          c.fadeMs,
          c.muteMics,
        ];
      },
      make: () => {
        const c = useCoverStore.getState();
        const { image, title, subtitle, countdown, musicId, volume, fadeMs, muteMics, muted } = c;
        return {
          part: 'cover',
          settings: { image, title, subtitle, countdown, musicId, volume, fadeMs, muteMics, muted },
          on: c.on,
          endsAt: c.endsAt,
        };
      },
      subscribe: useCoverStore.subscribe,
    },
    {
      read: () => {
        const p = usePlayerStore.getState();
        return [p.mediaId, p.playing, p.position, p.at, p.loop, p.volume];
      },
      make: () => {
        const { mediaId, playing, position, at, loop, volume } = usePlayerStore.getState();
        return { part: 'player', mediaId, playing, position, at, loop, volume };
      },
      subscribe: usePlayerStore.subscribe,
    },
    {
      read: () => {
        const m = useMixerStore.getState();
        return [m.channels, m.master];
      },
      make: () => {
        const { channels, master } = useMixerStore.getState();
        return { part: 'mixer', mixer: { channels, master } };
      },
      subscribe: useMixerStore.subscribe,
    },
    {
      // Follow me's framing: a few numbers, at most about 8 times a second, only on change.
      read: () => [useCameraViewsStore.getState().views],
      make: () => ({ part: 'views', views: useCameraViewsStore.getState().views }),
      subscribe: useCameraViewsStore.subscribe,
    },
    {
      // Where each video that goes out is (play, pause, position): the stream follows.
      read: () => [usePlaybackStore.getState().out],
      make: () => ({ part: 'playback', items: usePlaybackStore.getState().out }),
      subscribe: usePlaybackStore.subscribe,
    },
  ];

  const stops = parts.map((p) => {
    let last = p.read();
    send(p.make());
    return p.subscribe(() => {
      const now = p.read();
      if (now.every((v, i) => v === last[i])) return;
      last = now;
      send(p.make());
    });
  });
  return () => {
    for (const stop of stops) stop();
  };
}
