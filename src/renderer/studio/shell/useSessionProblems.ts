import { useEffect, useRef } from 'react';
import type { StreamStatus } from '../contract';
import { useSessionStore } from '../state/session';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { useLiveStatsStore, youtubeProblem } from '../state/liveStats';
import { recoveryNotices } from './recoveryNotices';

/** The session's problems, in words (status.error keys from src/electron/session.ts). */
const ERRORS: Record<string, { title: string; body: string }> = {
  noFfmpeg: {
    title: 'Onda can’t find its encoder',
    body: 'ffmpeg is missing from this copy of Onda. Reinstall Onda, or run pnpm ffmpeg:prepare when developing.',
  },
  noDestinations: {
    title: 'No channel could start',
    body: 'Check each channel’s stream key and server in Channels, then go live again.',
  },
  encoderStopped: {
    title: 'The stream stopped',
    body: 'The encoder kept stopping, so Onda ended the session. Check your connection and go live again.',
  },
  reconnectFailed: {
    title: 'The stream couldn’t reconnect',
    body: 'Onda tried for 10 minutes. Check your internet connection, then go live again. A recording that was running kept going.',
  },
  recordFolder: {
    title: 'Can’t record',
    body: 'Onda couldn’t write to your Movies/Videos folder.',
  },
};

/** Tells the creator, once, when the session stops with a problem or a channel fails. */
export function useSessionProblems(): void {
  const status = useSessionStore((s) => s.status);
  const notify = useUiStore((s) => s.notify);
  const lighten = useSessionStore((s) => s.lighten);
  const restore = useSessionStore((s) => s.restore);
  const seen = useRef<StreamStatus | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = status;
    if (!status) return;
    // Dropped and reconnecting: say so once, and again when it's back (not an error).
    if (status.error === 'reconnecting' && before?.error !== 'reconnecting') {
      notify({
        tone: 'info',
        title: 'Connection lost: reconnecting',
        body: 'Onda keeps trying for up to 10 minutes and goes back on air by itself. A recording carries on.',
      });
    } else if (
      before?.error === 'reconnecting' &&
      status.error === null &&
      status.state === 'live' &&
      status.streaming
    ) {
      notify({ tone: 'info', title: 'Back on air', body: 'The stream reconnected.' });
    }
    if (status.error && status.error !== 'reconnecting' && status.error !== before?.error) {
      notify({
        tone: 'error',
        ...(ERRORS[status.error] ?? { title: 'The stream stopped', body: status.error }),
      });
    }
    if (status.adaptedKbps && status.adaptedKbps !== before?.adaptedKbps) {
      notify({
        tone: 'info',
        title: `Bitrate lowered to ${status.adaptedKbps} kb/s`,
        body: 'Your upload couldn’t keep up, so viewers were buffering. Onda restarted the stream at a rate it carries.',
      });
    }
    if (status.advice === 'upload' && before?.advice !== 'upload') {
      notify({
        tone: 'error',
        title: 'Your upload is too slow for this picture size',
        body: status.canLighten
          ? 'Even at the lowest bitrate the stream falls behind. A smaller picture looks better at the bitrate your upload carries: lighten the stream (a 2–3 second pause), or use a wired connection.'
          : 'Even at the lowest bitrate the stream falls behind. Use a wired connection, or close anything else using the internet.',
        ...(status.canLighten
          ? { action: { label: 'Lighten stream', run: () => void lighten() } }
          : {}),
      });
    }
    for (const n of recoveryNotices(before, status, useStudioStore.getState().studioMode)) {
      const { action, ...rest } = n;
      notify({
        ...rest,
        ...(action
          ? {
              action: {
                label: action.label,
                run: () => void (action.does === 'lighten' ? lighten() : restore()),
              },
            }
          : {}),
      });
    }
    for (const d of status.destinations) {
      const was = before?.destinations.find((x) => x.id === d.id);
      if (d.state === 'failed' && was?.state !== 'failed') {
        notify({
          tone: 'error',
          title: `${d.name} didn’t connect`,
          body: d.reason ?? 'Check its stream key (Channels › edit). The other channels carry on.',
        });
      }
    }
  }, [status, notify, lighten, restore]);
}

/**
 * Tells the creator when YouTube itself says the stream isn't reaching viewers (not receiving,
 * bad health, the event not started, private): once per problem, again only after it cleared.
 */
export function useYouTubeProblems(): void {
  const problem = youtubeProblem(useLiveStatsStore((s) => s.stats.youtube));
  const notify = useUiStore((s) => s.notify);
  const said = useRef<string | null>(null);
  const kind = problem?.kind ?? null;
  useEffect(() => {
    if (kind === said.current) return;
    said.current = kind;
    if (problem) notify({ tone: 'error', title: problem.title, body: problem.body });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per kind, not per reading
  }, [kind, notify]);
}
