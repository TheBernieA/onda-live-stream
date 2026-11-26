import type { StreamStatus } from '../contract';
import { streamMode as mode } from '../lib/format';

export interface RecoveryNotice {
  tone: 'info' | 'error';
  title: string;
  body?: string;
  /** The button the notice offers (the hook turns it into the session call). */
  action?: { label: string; does: 'lighten' | 'restore' };
}

const UNCHANGED = 'Your settings are unchanged; the next stream starts with them.';

/**
 * What to tell the creator as the session copes with a computer that can't keep up, and as it
 * comes back (src/engine/recovery.ts decides; main reports it in the status).
 */
export function recoveryNotices(
  before: StreamStatus | null,
  status: StreamStatus,
  /** Studio mode has an Edit preview to pause; the single picture only slows its effects. */
  studioMode = true,
): RecoveryNotice[] {
  const out: RecoveryNotice[] = [];
  const live = status.state === 'live';
  if (status.advice === 'computer' && before?.advice !== 'computer') {
    // Already lightened and eased off: it went on struggling at the lighter mode.
    const still = Boolean(before?.easeOff && status.lightened);
    const next = status.canLighten
      ? `lighten the stream${still ? ' further' : ''} (a 2–3 second pause), or close other busy apps.`
      : 'the stream is as light as it goes: close other busy apps.';
    out.push({
      tone: 'error',
      title: still
        ? 'Still can’t keep up at this mode'
        : 'This computer can’t keep up with the stream',
      body: still
        ? `Viewers may see stutter: ${next}`
        : `${studioMode ? 'Onda paused the Edit preview' : 'Onda slowed the studio’s camera effects'} to free it up. If viewers still see stutter, ${next}`,
      ...(status.canLighten
        ? { action: { label: 'Lighten stream', does: 'lighten' as const } }
        : {}),
    });
  } else if (live && before?.easeOff && !status.easeOff) {
    // The ease-off ended (the warning may have gone already, with a restart).
    out.push({
      tone: 'info',
      title: 'Keeping up again',
      body: studioMode ? 'The Edit preview is back.' : 'The studio is back to full speed.',
    });
  } else if (live && before?.state === 'live' && before.advice === 'computer' && !status.advice) {
    out.push({ tone: 'info', title: 'This computer is keeping up again' });
  }
  // A mode change Onda made for the computer (other restarts can change size too: not these).
  const was = before?.height ? before.height * (before.frameRate ?? 30) : 0;
  const now = status.height ? status.height * (status.frameRate ?? 30) : 0;
  const changed = was > 0 && now > 0;
  if (changed && status.height && status.lightened && now < was) {
    out.push({
      tone: 'info',
      title: `Stream lightened to ${mode(status.height, status.frameRate)}`,
      body:
        (status.lightened === 'auto'
          ? 'This computer still couldn’t keep up, so Onda switched to a lighter mode. It goes back up once the computer has kept up for a while. '
          : 'Until you go back up (offered once the computer has kept up for 2 minutes). ') +
        UNCHANGED,
    });
  } else if (changed && status.height && before?.lightened && now > was) {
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
  // No sound reaching viewers (a muted mic or master, Cover's mic muting, a lost device).
  if (live && status.silent && !before?.silent)
    out.push({
      tone: 'error',
      title: 'Your stream has no sound',
      body: 'Viewers have heard nothing for 15 seconds. Check the Microphone and Master aren’t muted or turned all the way down, that Cover isn’t muting your mics, and that Settings › Audio uses the right microphone.',
    });
  else if (live && !status.silent && before?.silent)
    out.push({ tone: 'info', title: 'Your stream has sound again' });
  return out;
}
