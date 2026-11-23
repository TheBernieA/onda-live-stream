import { Plus } from 'lucide-react';
import { IconButton } from '../components/Button';
import { ChannelEditor } from '../mixer/ChannelEditor';
import { ChannelStrip, MasterStrip } from '../mixer/ChannelStrip';
import { useMixerStore } from '../state/mixer';
import { useUiStore } from '../state/ui';

export function MixerDock() {
  const channels = useMixerStore((s) => s.channels);
  const editing = useMixerStore((s) => s.channels.find((c) => c.id === s.editing));
  return (
    <div className="relative flex h-full gap-2 p-2">
      <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
        {channels.map((ch) => (
          <ChannelStrip key={ch.id} ch={ch} />
        ))}
      </div>
      <MasterStrip />
      {editing && <ChannelEditor ch={editing} />}
    </div>
  );
}

export function MixerActions() {
  const notify = useUiStore((s) => s.notify);
  return (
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
  );
}
