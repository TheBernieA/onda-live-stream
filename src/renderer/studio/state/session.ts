import { create } from 'zustand';
import { StreamSettingsSchema } from '../../../engine/types';
import type { StreamStatus } from '../contract';
import { usePrefsStore } from './prefs';
import { useStudioStore } from './studio';
import { useUiStore } from './ui';

interface SessionState {
  /** The session as main reports it; null until the first report. */
  status: StreamStatus | null;
  /**
   * The recording began with the stream ("Record while streaming"), so it ends with it. One
   * started with Record keeps going when the stream ends.
   */
  recordingWithStream: boolean;
  /** Go live (stream: true) and/or record. */
  start: (what: { stream: boolean; record: boolean }) => Promise<void>;
  stop: (what: { stream: boolean; record: boolean }) => Promise<void>;
  /** Restart the stream one mode lighter for this session (the settings stay as they are). */
  lighten: () => Promise<boolean>;
  /** Go back up one mode, towards the settings. */
  restore: () => Promise<boolean>;
}

/** What main needs to go live: the channels and the stream settings, as the studio has them. */
function request(what: { stream: boolean; record: boolean }) {
  const { destinations, title, description } = useStudioStore.getState();
  const p = usePrefsStore.getState();
  return {
    ...what,
    destinations: destinations.map(({ id, platform, name, url, enabled, page }) => ({
      id,
      platform,
      name,
      url,
      enabled,
      ...(platform === 'facebook' && page ? { page } : {}),
    })),
    settings: StreamSettingsSchema.parse({
      performance: p.performance,
      outputMode: p.outputMode,
      quality: p.quality,
      encoding: p.encoding,
      autoLighten: p.autoLighten,
      recording: { folder: null, recordWhileStreaming: p.recordWhileStreaming },
    }),
    // For the YouTube event Onda makes when the stream key has none.
    broadcast: {
      title,
      description,
      events: Object.fromEntries(
        destinations
          .filter((d) => d.platform === 'youtube')
          .map((d) => [d.id, { privacy: d.privacy, latency: d.latency }]),
      ),
    },
  };
}

/** A mode change main couldn't make (a stale button): say so rather than nothing. */
function said(ok: boolean): boolean {
  if (!ok)
    useUiStore.getState().notify({
      tone: 'info',
      title: 'Can’t change the stream’s mode right now',
      body: 'It’s starting or reconnecting, or already at that mode. Try again in a moment.',
    });
  return ok;
}

/** The live session: going live and recording run in main; this is the page's view of them. */
export const useSessionStore = create<SessionState>()((set, get) => ({
  status: null,
  recordingWithStream: false,
  start: async (what) => {
    const before = get().status;
    const alreadyRecording = before?.recording ?? false;
    if (what.stream && what.record && !alreadyRecording) set({ recordingWithStream: true });
    else if (what.record && !what.stream) set({ recordingWithStream: false });
    const status = await window.onda.session.start(request(what));
    if (status) set({ status });
  },
  stop: async (what) => {
    if (what.record) set({ recordingWithStream: false });
    await window.onda.session.stop(what);
  },
  lighten: async () => said((await window.onda.session.lighten()) ?? false),
  restore: async () => said((await window.onda.session.restore()) ?? false),
}));

/**
 * Listen for the session's status (App does, for the page's life), and pass "Lighten by
 * itself" on to a running session when it's switched (the rest of the settings apply from the
 * next start).
 */
export function followSession(): () => void {
  const offStatus = window.onda.session.onStatus((status) =>
    useSessionStore.setState(
      status.recording ? { status } : { status, recordingWithStream: false },
    ),
  );
  const offPrefs = usePrefsStore.subscribe((p, before) => {
    if (p.autoLighten !== before.autoLighten)
      void window.onda.session.setAutoLighten(p.autoLighten);
  });
  return () => {
    offStatus();
    offPrefs();
  };
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
