import { useEffect, useRef } from 'react';
import type { StreamStatus } from '../contract';
import { useSessionStore } from '../state/session';
import { useUiStore } from '../state/ui';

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
        body: 'Even at the lowest bitrate the stream falls behind. Choose Light (720p) in Settings › Output, or use a wired connection.',
      });
    }
    if (status.advice === 'computer' && before?.advice !== 'computer') {
      notify({
        tone: 'error',
        title: 'This computer can’t keep up with the stream',
        body: status.canLighten
          ? 'Onda paused the Edit preview to free it up. If viewers still see stutter, lighten the stream (a 2–3 second pause), or close other busy apps.'
          : 'Onda paused the Edit preview to free it up. The stream is already as light as it goes: close other busy apps.',
        ...(status.canLighten
          ? { action: { label: 'Lighten stream', run: () => void lighten() } }
          : {}),
      });
    } else if (before?.advice === 'computer' && !status.advice && status.state === 'live') {
      notify({ tone: 'info', title: 'This computer is keeping up again' });
    }
    if (status.lightened && status.height && status.height !== before?.height && before?.height) {
      notify({
        tone: 'info',
        title: `Stream lightened to ${status.height}p ${status.frameRate ?? 30} fps`,
        body:
          status.lightened === 'auto'
            ? 'This computer still couldn’t keep up, so Onda switched to a lighter mode. Your settings are unchanged; the next stream starts with them.'
            : 'For the rest of this stream. Your settings are unchanged; the next stream starts with them.',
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
  }, [status, notify, lighten]);
}
