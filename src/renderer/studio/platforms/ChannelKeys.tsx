import { useEffect } from 'react';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import type { KeyChannel } from '../contract';
import { cn } from '../lib/cn';
import { useStreamKeysStore } from '../state/streamKeys';

/** A key picked from a connected channel (main fetches and saves it; the page never has it). */
export interface PickedKey {
  channelId: string;
  channelName: string;
  streamId: string;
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
