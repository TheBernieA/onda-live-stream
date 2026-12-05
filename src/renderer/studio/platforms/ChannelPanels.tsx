import { useEffect, useState } from 'react';
import { ChevronDown, KeyRound, LoaderCircle, TriangleAlert } from 'lucide-react';
import type { ChannelStreamKey, ChannelStreamKeys, ConnectedAccount } from '../contract';
import { Button } from '../components/Button';
import { cn } from '../lib/cn';
import { useChannels } from '../state/accounts';
import { disconnectAccount } from '../state/deletions';
import { useStreamKeysStore } from '../state/streamKeys';
import { useStudioStore } from '../state/studio';
import type { PickedKey } from './ChannelKeys';

/** Keys shown before "More keys" (YouTube makes one per scheduled event: lists get long). */
const SHOWN_KEYS = 3;

/**
 * A YouTube destination's channel, one panel per connected channel: a tab for each, and the
 * chosen channel's own keys, status and Disconnect underneath. Choosing a channel takes its
 * default key (the destination is named after it); another of its keys is one click away.
 * A new destination opens on the first channel no other destination uses.
 */
export function ChannelPanels({
  destinationId,
  picked,
  onPick,
  current,
  autoPick,
}: {
  /** The destination being edited (null: a new one). */
  destinationId: string | null;
  picked: PickedKey | null;
  onPick: (p: PickedKey | null) => void;
  /** The key the destination uses now (its channel and stream), if known. */
  current: { channelId: string; streamId: string } | null;
  /** Take the shown channel's default key by itself (a new destination, or a key-less one). */
  autoPick: boolean;
}) {
  const channels = useChannels('youtube');
  const usedBy = useUsedBy(destinationId);
  const [tab, setTab] = useState<string | null>(null);
  const [chose, setChose] = useState(false);
  const preferred =
    current?.channelId ??
    channels.find((c) => (usedBy[c.id] ?? []).length === 0)?.id ??
    channels[0]?.id;
  const shownId = tab ?? picked?.channelId ?? preferred;
  const shown = channels.find((c) => c.id === shownId) ?? channels[0];
  const keys = useChannelKeys(shown?.id ?? null);

  // Its default key, once the list arrives: for a new destination, or a channel just chosen.
  useEffect(() => {
    if (!shown || !Array.isArray(keys) || !keys.length) return;
    if (!(autoPick || chose)) return;
    if (picked?.channelId === shown.id || current?.channelId === shown.id) return;
    const k = defaultKey(keys);
    onPick({ channelId: shown.id, channelName: shown.name, streamId: k.id });
  }, [shown, keys, autoPick, chose, picked, current, onPick]);

  if (!channels.length || !shown) return null;
  const others = usedBy[shown.id] ?? [];

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-ink-2">Channel</span>
      {channels.length > 1 && (
        <div role="tablist" aria-label="Channel" className="flex flex-wrap gap-1.5">
          {channels.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === shown.id}
              onClick={() => {
                setTab(c.id);
                setChose(true);
              }}
              className={cn(
                'max-w-48 truncate rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition',
                c.id === shown.id
                  ? 'border-accent/60 bg-accent/[0.09] text-ink'
                  : 'border-line text-ink-2 hover:border-line-strong hover:bg-raised',
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <ChannelPanel
        channel={shown}
        keys={keys}
        others={others}
        chosenId={
          picked?.channelId === shown.id
            ? picked.streamId
            : !picked && current?.channelId === shown.id
              ? current.streamId
              : null
        }
        inUseId={current?.channelId === shown.id ? current.streamId : null}
        onPick={(k) =>
          onPick(
            k && !(current?.channelId === shown.id && current.streamId === k.id)
              ? { channelId: shown.id, channelName: shown.name, streamId: k.id }
              : null,
          )
        }
      />
    </div>
  );
}

function ChannelPanel({
  channel,
  keys,
  others,
  chosenId,
  inUseId,
  onPick,
}: {
  channel: ConnectedAccount;
  keys: ChannelStreamKeys | undefined;
  /** Other destinations streaming with this channel's keys. */
  others: string[];
  chosenId: string | null;
  inUseId: string | null;
  onPick: (k: ChannelStreamKey | null) => void;
}) {
  const [all, setAll] = useState(false);
  const list = Array.isArray(keys) ? sortKeys(keys) : [];
  const visible = all ? list : list.slice(0, SHOWN_KEYS);
  // Keep the chosen key in view even when it's past the first few.
  const chosen = list.find((k) => k.id === chosenId);
  if (chosen && !visible.includes(chosen)) visible.push(chosen);

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-bg/40 p-3">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{channel.name}</span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void disconnectAccount('youtube', channel)}
        >
          Disconnect
        </Button>
      </div>
      {others.length > 0 && (
        <p className="flex items-start gap-1.5 text-xs text-warn">
          <TriangleAlert size={13} className="mt-px shrink-0" />
          {others.join(', ')} already streams to this channel. Two destinations on one key send one
          stream twice: pick another of its keys, or another channel.
        </p>
      )}
      {keys === undefined ? (
        <span className="flex items-center gap-2 text-xs text-ink-3">
          <LoaderCircle size={13} className="animate-spin" /> Finding its stream keys…
        </span>
      ) : keys === 'liveOff' ? (
        <p className="text-xs text-warn">
          Live streaming isn’t turned on for {channel.name} yet. In YouTube Studio on this channel,
          choose Create › Go live and follow the steps (the first time, YouTube can take up to 24
          hours).
        </p>
      ) : keys === null ? (
        <p className="text-xs text-ink-3">
          Couldn’t read {channel.name}’s stream keys. Check your connection, or paste a key below.
        </p>
      ) : list.length === 0 ? (
        <p className="text-xs text-ink-3">
          {channel.name} has no stream key yet. Open YouTube Studio › Go live once to make one, or
          paste a key below.
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label={`${channel.name}’s stream keys`}
          className="flex flex-col gap-1"
        >
          {visible.map((k) => {
            const on = k.id === chosenId;
            return (
              <button
                key={k.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onPick(on ? null : k)}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition',
                  on
                    ? 'border-accent/60 bg-accent/[0.09]'
                    : 'border-line hover:border-line-strong hover:bg-raised',
                )}
              >
                <KeyRound size={14} className={on ? 'text-accent' : 'text-ink-3'} />
                <span className="min-w-0 flex-1 truncate text-[13px]">{k.title}</span>
                <span className="shrink-0 text-xs text-ink-3">
                  {k.active ? (
                    <span className="text-live">live now</span>
                  ) : k.created ? (
                    `made ${madeOn.format(k.created)}`
                  ) : null}
                  {k.id === inUseId && ' · in use'}
                </span>
              </button>
            );
          })}
          {list.length > SHOWN_KEYS && (
            <button
              type="button"
              onClick={() => setAll((a) => !a)}
              className="flex items-center gap-1 self-start px-1 text-xs text-accent hover:underline"
            >
              <ChevronDown size={12} className={cn('transition', all && 'rotate-180')} />
              {all ? 'Fewer keys' : `More keys (${list.length - SHOWN_KEYS})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** A channel's keys, read once per channel while the dialog is open (undefined: still loading). */
function useChannelKeys(channelId: string | null): ChannelStreamKeys | undefined {
  const [read, setRead] = useState<Record<string, ChannelStreamKeys>>({});
  useEffect(() => {
    if (!channelId || channelId in read) return;
    let live = true;
    void window.onda.streamKeys
      .ofChannel(channelId)
      .catch(() => null)
      .then((keys) => {
        if (live) setRead((r) => ({ ...r, [channelId]: keys }));
      });
    return () => {
      live = false;
    };
  }, [channelId, read]);
  return channelId ? read[channelId] : undefined;
}

/** Which other YouTube destinations stream with each channel's keys (by channel id). */
function useUsedBy(destinationId: string | null): Record<string, string[]> {
  const destinations = useStudioStore((s) => s.destinations);
  const keyed = useStreamKeysStore((s) => s.channels);
  const identify = useStreamKeysStore((s) => s.identify);
  const ids = destinations
    .filter((d) => d.platform === 'youtube' && d.id !== destinationId)
    .map((d) => d.id);
  const idList = ids.join(',');
  useEffect(() => {
    if (idList) void identify(idList.split(','));
  }, [idList, identify]);
  const out: Record<string, string[]> = {};
  for (const d of destinations) {
    if (!ids.includes(d.id)) continue;
    const k = keyed[d.id];
    if (k?.state === 'channel') (out[k.id] ??= []).push(d.name);
  }
  return out;
}

/**
 * YouTube's "Default stream key" first, then one receiving a stream now, then the newest (tools
 * make a key per broadcast, named after its video id: by name, the list meant nothing).
 */
export function sortKeys(keys: ChannelStreamKey[]): ChannelStreamKey[] {
  const isDefault = (k: ChannelStreamKey): boolean => /default/i.test(k.title);
  return [...keys].sort(
    (a, b) =>
      Number(isDefault(b)) - Number(isDefault(a)) ||
      Number(b.active ?? false) - Number(a.active ?? false) ||
      (b.created ?? 0) - (a.created ?? 0) ||
      a.title.localeCompare(b.title),
  );
}

const madeOn = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const defaultKey = (keys: ChannelStreamKey[]): ChannelStreamKey =>
  sortKeys(keys)[0] ?? (keys[0] as ChannelStreamKey);
