import type { ConnectedAccount, KeyChannel } from '../contract';
import { useAccountsStore } from '../state/accounts';
import { useStreamKeysStore } from '../state/streamKeys';
import { useStudioStore } from '../state/studio';
import { sortKeys } from './ChannelPanels';
import { MAX_DESTINATIONS } from './platforms';

/**
 * Every connected YouTube channel gets a destination of its own (switched off, with its default
 * or newest key), so it shows on the channels strip with its own viewers and likes. Once per
 * channel: a destination the creator deletes doesn't come back.
 */

const DONE_KEY = 'onda.channelDestinations';

function readDone(): Set<string> {
  try {
    const raw = localStorage.getItem(DONE_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function writeDone(done: Set<string>): void {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify([...done]));
  } catch {
    // Unavailable: it asks again next time, and finds the destination already there.
  }
}

/**
 * Which connected channels need a destination: not handled before, and no YouTube destination's
 * key streams to them. `wait` when a destination's channel isn't known yet (offline): adding then
 * could make a second destination for the same channel. Pure.
 */
export function channelsNeedingDestination(
  channels: readonly ConnectedAccount[],
  keyed: readonly (KeyChannel | undefined)[],
  done: ReadonlySet<string>,
): { add: ConnectedAccount[]; handled: string[]; wait: boolean } {
  const fresh = channels.filter((c) => !done.has(c.id));
  if (!fresh.length) return { add: [], handled: [], wait: false };
  if (keyed.some((k) => k === undefined || k.state === 'unknown'))
    return { add: [], handled: [], wait: true };
  const used = new Set(keyed.flatMap((k) => (k?.state === 'channel' ? [k.id] : [])));
  return {
    add: fresh.filter((c) => !used.has(c.id)),
    handled: fresh.map((c) => c.id),
    wait: false,
  };
}

let running = false;

/** Add what's needed now (one run at a time). */
export async function ensureChannelDestinations(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const channels = useAccountsStore.getState().accounts.youtube ?? [];
    const done = readDone();
    if (!channels.some((c) => !done.has(c.id))) return;
    const youtube = useStudioStore.getState().destinations.filter((d) => d.platform === 'youtube');
    const keys = useStreamKeysStore.getState();
    await keys.identify(youtube.map((d) => d.id));
    const keyed = youtube.map((d) => useStreamKeysStore.getState().channels[d.id]);
    const plan = channelsNeedingDestination(channels, keyed, done);
    if (plan.wait) return;
    const skipped = new Set<string>();
    for (const c of plan.add) {
      const studio = useStudioStore.getState();
      // No room (8 destinations): not handled, so it comes once there's room.
      if (studio.destinations.length >= MAX_DESTINATIONS) {
        skipped.add(c.id);
        continue;
      }
      const id = studio.addDestination({
        platform: 'youtube',
        name: c.name,
        url: '',
        syncTitle: true,
      });
      studio.updateDestination(id, { enabled: false });
      const list = await window.onda.streamKeys.ofChannel(c.id).catch(() => null);
      const key = Array.isArray(list) ? sortKeys(list)[0] : undefined;
      if (key) await keys.takeChannelKey(id, c.id, key.id);
    }
    for (const id of plan.handled) if (!skipped.has(id)) done.add(id);
    writeDone(done);
  } finally {
    running = false;
  }
}

/** Keep doing it as channels are connected (App, for the page's life). Returns the stop. */
export function startChannelDestinations(): () => void {
  void ensureChannelDestinations();
  return useAccountsStore.subscribe((s, was) => {
    if (s.accounts.youtube !== was.accounts.youtube) void ensureChannelDestinations();
  });
}
