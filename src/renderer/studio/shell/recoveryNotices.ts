import type { StreamStatus } from '../contract';

export interface RecoveryNotice {
  tone: 'info' | 'error';
  title: string;
  body?: string;
  /** The button the notice offers (the hook turns it into the session call). */
  action?: { label: string; does: 'lighten' | 'restore' };
}

const mode = (h: number, fps: number | undefined): string => `${h}p ${fps ?? 30} fps`;
const UNCHANGED = 'Your settings are unchanged; the next stream starts with them.';

/**
 * What to tell the creator as the session copes with a computer that can't keep up, and as it
 * comes back (src/engine/recovery.ts decides; main reports it in the status).
 */
export function recoveryNotices(
  before: StreamStatus | null,
  status: StreamStatus,
): RecoveryNotice[] {
  const out: RecoveryNotice[] = [];
  if (status.advice === 'computer' && before?.advice !== 'computer') {
    out.push({
      tone: 'error',
      title: 'This computer can’t keep up with the stream',
      body: status.canLighten
        ? 'Onda paused the Edit preview to free it up. If viewers still see stutter, lighten the stream (a 2–3 second pause), or close other busy apps.'
        : 'Onda paused the Edit preview to free it up. The stream is already as light as it goes: close other busy apps.',
      ...(status.canLighten
        ? { action: { label: 'Lighten stream', does: 'lighten' as const } }
        : {}),
    });
  } else if (before?.advice === 'computer' && !status.advice && status.state === 'live') {
    // Cleared while live (a restart clears it too, but goes through 'starting' first).
    out.push(
      before.easeOff && !status.easeOff
        ? { tone: 'info', title: 'Keeping up again', body: 'The Edit preview is back.' }
        : { tone: 'info', title: 'This computer is keeping up again' },
    );
  }
  const was = before?.height ? before.height * (before.frameRate ?? 30) : 0;
  const now = status.height ? status.height * (status.frameRate ?? 30) : 0;
  if (was && now && status.height && now < was) {
    out.push({
      tone: 'info',
      title: `Stream lightened to ${mode(status.height, status.frameRate)}`,
      body:
        (status.lightened === 'auto'
          ? 'This computer still couldn’t keep up, so Onda switched to a lighter mode. It goes back up once the computer has kept up for a while. '
          : 'Until you go back up (offered once the computer has kept up for 2 minutes). ') +
        UNCHANGED,
    });
  } else if (was && now && status.height && now > was) {
    out.push({
      tone: 'info',
      title: `Stream back up to ${mode(status.height, status.frameRate)}`,
      body: status.lightened
        ? 'One step back towards your settings.'
        : 'Back at your settings’ own mode.',
    });
  }
  if (status.canRestore && !before?.canRestore && status.restoreTo) {
    const to = mode(status.restoreTo.height, status.restoreTo.fps);
    out.push({
      tone: 'info',
      title: 'This computer has kept up for 2 minutes',
      body: `You can go back up to ${to} (a 2–3 second pause for viewers). If it struggles again, Onda warns you as before.`,
      action: { label: `Back to ${to}`, does: 'restore' },
    });
  }
  return out;
}
