import { create } from 'zustand';
import { deskWrites } from '../../../engine/audio/desk';
import type { Processing } from '../../../engine/audio/processingSchema';
import type { DeskResult } from '../contract';
import { askConfirm } from '../state/confirm';
import { deskTarget } from '../state/desk';
import { useUiStore } from '../state/ui';
import { noteText } from './presets';

/**
 * The sound desk from the studio: read a desk channel, send processing to one (after showing
 * what will change), and put back what it had. Fitting and messages are the engine's
 * (`deskWrites`); the network is main's.
 */

const notify = (title: string, body?: string, tone: 'info' | 'error' = 'info'): void =>
  useUiStore.getState().notify({ title, ...(body ? { body } : {}), tone });

/** A desk answer's value, or null with the reason shown. */
function valueOf<T>(r: DeskResult<T> | null): T | null {
  if (!r) return null;
  if (r.ok) return r.value;
  notify('The sound desk didn’t do that', r.error, 'error');
  return null;
}

/** What a desk channel had before the last send, to put back. */
export const useDeskUndo = create<{ channel: number; previous: Processing } | null>()(() => null);

export async function deskStatus(): Promise<{ answering: boolean; error: string | null } | null> {
  const t = deskTarget();
  if (!t) return null;
  const r = await window.onda.desk.status(t);
  if (r?.ok) return r.value;
  return { answering: false, error: r?.error ?? null };
}

export async function deskChannelNames(): Promise<(string | null)[]> {
  const t = deskTarget();
  if (!t) return [];
  const r = await window.onda.desk.channels(t);
  return r?.ok ? r.value.map((x) => x.name) : [];
}

export async function readDesk(channel: number) {
  const t = deskTarget();
  if (!t) return null;
  return valueOf(await window.onda.desk.read(t, channel));
}

/** Send processing to a desk channel, after a confirmation listing what changes. */
export async function sendToDesk(
  channel: number,
  processing: Processing,
  what: string,
): Promise<boolean> {
  const t = deskTarget();
  if (!t) {
    notify('Set up the sound desk first', 'Settings › Audio › Sound desk.', 'error');
    return false;
  }
  const { notes } = deskWrites(t.profile, channel, processing);
  const yes = await askConfirm({
    title: `Send ${what} to channel ${channel} on the desk?`,
    body: (
      <>
        <p>The {t.profile.name} changes at once: the room and the stream hear it.</p>
        {notes.length > 0 && (
          <ul className="mt-2 list-disc pl-4">
            {notes.map((n, i) => (
              <li key={i}>{noteText(n)}</li>
            ))}
          </ul>
        )}
      </>
    ),
    action: 'Send',
  });
  if (!yes) return false;
  const r = valueOf(await window.onda.desk.write(t, channel, processing));
  if (!r) return false;
  if (r.previous) useDeskUndo.setState({ channel, previous: r.previous }, true);
  notify(`Desk channel ${channel} set`);
  return true;
}

/** Put the last-changed desk channel back as it was. */
export async function undoDeskSend(): Promise<void> {
  const u = useDeskUndo.getState();
  const t = deskTarget();
  if (!u || !t) return;
  const r = valueOf(await window.onda.desk.write(t, u.channel, u.previous));
  if (!r) return;
  useDeskUndo.setState(null, true);
  notify(`Desk channel ${u.channel} put back`);
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
