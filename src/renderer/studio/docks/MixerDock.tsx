import { useState } from 'react';
import { Lock, LockOpen, Plus } from 'lucide-react';
import { IconButton } from '../components/Button';
import { ChannelRow, MasterRow } from '../mixer/ChannelRow';
import { StudioSound } from '../mixer/StudioSound';
import { useMixerStore } from '../state/mixer';
import { useUiStore } from '../state/ui';

/**
 * Inputs as rows (they fit a short panel), the stream bus pinned at the bottom. A row's grip
 * drags it to another place in the order (a line shows where it lands).
 */
export function MixerDock() {
  const channels = useMixerStore((s) => s.channels);
  const moveChannel = useMixerStore((s) => s.moveChannel);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ id: string; above: boolean } | null>(null);
  const endDrag = (): void => {
    setDragging(null);
    setDropAt(null);
  };
  const drop = (id: string, above: boolean): void => {
    if (!dragging || dragging === id) return;
    const rest = channels.filter((c) => c.id !== dragging);
    const i = rest.findIndex((c) => c.id === id);
    if (i >= 0) moveChannel(dragging, above ? i : i + 1);
  };
  return (
    <div className="flex h-full flex-col gap-1.5 p-2">
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
        {channels.map((ch) => (
          <ChannelRow
            key={ch.id}
            ch={ch}
            drag={{
              dragging: dragging === ch.id,
              dropLine: dropAt?.id === ch.id && dragging !== ch.id ? dropAt.above : null,
              onDragStart: () => setDragging(ch.id),
              onDragOver: (above) => setDropAt({ id: ch.id, above }),
              onDrop: (above) => {
                drop(ch.id, above);
                endDrag();
              },
              onDragEnd: endDrag,
            }}
          />
        ))}
      </div>
      <MasterRow />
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
