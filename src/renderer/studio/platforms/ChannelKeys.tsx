import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, KeyRound, LoaderCircle, TriangleAlert } from 'lucide-react';
import type { AccountPlatform, ChannelStreamKeys, ConnectedAccount, KeyChannel } from '../contract';
import { cn } from '../lib/cn';
import { useChannels } from '../state/accounts';
import { useStreamKeysStore } from '../state/streamKeys';

/** A key picked from a connected channel (main fetches and saves it; the page never has it). */
export interface PickedKey {
  channelId: string;
  channelName: string;
  streamId: string;
}

type Listed = { channel: ConnectedAccount; keys: ChannelStreamKeys };

/**
 * The connected channels' stream keys, by name, to pick one instead of pasting it. Keys stay in
 * main: picking one saves it there for the destination.
 */
export function ChannelKeyPicker({
  platform,
  picked,
  onPick,
  current = null,
  pickOnlyKey = false,
}: {
  platform: AccountPlatform;
  picked: PickedKey | null;
  onPick: (p: PickedKey | null) => void;
  /** The key the destination uses now (shown as chosen until another is picked). */
  current?: { channelId: string; streamId: string } | null;
  /** When the channels have one key between them, pick it (a new destination). */
  pickOnlyKey?: boolean;
}) {
  const channels = useChannels(platform);
  // The lists, for the channels they were read for (other channels: still loading).
  const [read, setRead] = useState<{ of: ConnectedAccount[]; listed: Listed[] } | null>(null);
  const listed = read?.of === channels ? read.listed : null;

  useEffect(() => {
    let live = true;
    void Promise.all(
      channels.map(async (channel) => ({
        channel,
        keys: await window.onda.streamKeys.ofChannel(channel.id).catch(() => null),
      })),
    ).then((l) => {
      if (live) setRead({ of: channels, listed: l });
    });
    return () => {
      live = false;
    };
  }, [channels]);

  // One key in all: nothing to choose, so it's chosen (once, when the list arrives). Not when a
  // channel's keys couldn't be read: the "only" key may well be another channel's (a second
  // channel without live streaming on took the first channel's key, and its name).
  const autoPicked = useRef(false);
  useEffect(() => {
    if (!pickOnlyKey || !listed || picked || autoPicked.current) return;
    autoPicked.current = true;
    if (listed.some(({ keys }) => !Array.isArray(keys))) return;
    const all = listed.flatMap(({ channel, keys }) =>
      (Array.isArray(keys) ? keys : []).map((k) => ({ channel, k })),
    );
    const only = all.length === 1 ? all[0] : undefined;
    if (only)
      onPick({ channelId: only.channel.id, channelName: only.channel.name, streamId: only.k.id });
  }, [pickOnlyKey, listed, picked, onPick]);

  if (!channels.length) return null;
  if (!listed) {
    return (
      <div className="flex items-center gap-2 px-1 text-xs text-ink-3">
        <LoaderCircle size={13} className="animate-spin" /> Finding your channels’ stream keys…
      </div>
    );
  }
  return (
    <div role="radiogroup" aria-label="Stream key from a channel" className="flex flex-col gap-1">
      {listed.map(({ channel, keys }) =>
        keys === 'liveOff' ? (
          <p key={channel.id} className="px-1 text-xs text-warn">
            Live streaming isn’t turned on for {channel.name} yet. In YouTube Studio on that
            channel, choose Create › Go live and follow the steps (the first time, YouTube can take
            up to 24 hours).
          </p>
        ) : keys === null ? (
          <p key={channel.id} className="px-1 text-xs text-ink-3">
            Couldn’t read {channel.name}’s stream keys. Check your connection, or paste a key.
          </p>
        ) : keys.length === 0 ? (
          <p key={channel.id} className="px-1 text-xs text-ink-3">
            {channel.name} has no stream key yet. Open YouTube Studio › Go live once to make one, or
            paste a key.
          </p>
        ) : (
          keys.map((k) => {
            const inUse = current?.channelId === channel.id && current.streamId === k.id;
            const on = picked ? picked.channelId === channel.id && picked.streamId === k.id : inUse;
            return (
              <button
                key={`${channel.id}:${k.id}`}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() =>
                  // The key in use is already saved: choosing it again changes nothing.
                  onPick(
                    on || inUse
                      ? null
                      : { channelId: channel.id, channelName: channel.name, streamId: k.id },
                  )
                }
                className={cn(
                  'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition',
                  on
                    ? 'border-accent/60 bg-accent/[0.09]'
                    : 'border-line hover:border-line-strong hover:bg-raised',
                )}
              >
                <KeyRound size={14} className={on ? 'text-accent' : 'text-ink-3'} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                  {channel.name}
                </span>
                <span className="truncate text-xs text-ink-3">
                  {k.title}
                  {inUse && ' · in use'}
                </span>
              </button>
            );
          })
        ),
      )}
    </div>
  );
}

/** Whose channel a destination's saved key opens, in a line (nothing until it's known). */
export function KeyChannelLine({ id }: { id: string }) {
  const found = useStreamKeysStore((s) => s.channels[id]);
  const identify = useStreamKeysStore((s) => s.identify);
  useEffect(() => {
    void identify([id]);
  }, [id, identify]);
  const text = keyChannelText(found);
  if (!text) return null;
  const ok = found?.state === 'channel';
  return (
    <div className={cn('flex items-center gap-1.5 text-xs', ok ? 'text-ok' : 'text-warn')}>
      {ok ? <CheckCircle2 size={13} /> : <TriangleAlert size={13} />}
      {text}
    </div>
  );
}

/** What a key's channel means for the creator (null: nothing worth saying). */
function keyChannelText(found: KeyChannel | undefined): string | null {
  switch (found?.state) {
    case 'channel':
      return `This key streams to ${found.name}.`;
    case 'other':
      return 'This key is from a channel Onda isn’t connected to: connect that channel so its chat, viewers and stream info work.';
    case 'notConnected':
      return 'Connect the channel this key is from to see its chat, viewers and likes.';
    case 'unknown':
      return 'Couldn’t check which channel this key is from (no connection to YouTube).';
    case 'noKey':
    case undefined:
      return null;
  }
}
