import { Lock, LockOpen, Plus } from 'lucide-react';
import { IconButton } from '../components/Button';
import { ChannelEditor } from '../mixer/ChannelEditor';
import { ChannelRow, MasterRow } from '../mixer/ChannelRow';
import { StudioSound } from '../mixer/StudioSound';
import { useMixerStore } from '../state/mixer';
import { useUiStore } from '../state/ui';

/** Inputs as rows (they fit a short panel), the stream bus pinned at the bottom. */
export function MixerDock() {
  const channels = useMixerStore((s) => s.channels);
  const editing = useMixerStore((s) => s.channels.find((c) => c.id === s.editing));
  return (
    <div className="flex h-full flex-col gap-1.5 p-2">
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
        {channels.map((ch) => (
          <ChannelRow key={ch.id} ch={ch} />
        ))}
      </div>
      <MasterRow />
      {editing && <ChannelEditor ch={editing} />}
      <StudioSound />
    </div>
  );
}

export function MixerActions() {
  const notify = useUiStore((s) => s.notify);
  const allLocked = useMixerStore((s) => s.master.locked && s.channels.every((c) => c.locked));
  const lockAll = useMixerStore((s) => s.lockAll);
  return (
    <>
      <IconButton
        icon={allLocked ? Lock : LockOpen}
        label={allLocked ? 'Unlock the mixer' : 'Lock the whole mixer'}
        size="sm"
        active={allLocked}
        onClick={() => lockAll(!allLocked)}
      />
      <IconButton
        icon={Plus}
        label="Add audio input"
        size="sm"
        onClick={() =>
          notify({
            tone: 'soon',
            title: 'Audio inputs are coming soon',
            body: 'Mics, line inputs and app audio arrive with sources.',
          })
        }
      />
    </>
  );
}
