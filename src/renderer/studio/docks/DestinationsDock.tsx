import { Plus, Radio } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { PlatformMark } from '../components/PlatformMark';
import { Switch } from '../components/Switch';
import { AddDestinationMenu } from '../platforms/AddDestinationMenu';
import { PLATFORMS } from '../platforms/platforms';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';

export function DestinationsDock() {
  const destinations = useStudioStore((s) => s.destinations);
  const update = useStudioStore((s) => s.updateDestination);
  const openSettings = useUiStore((s) => s.openSettings);

  if (destinations.length === 0) {
    return (
      <EmptyState
        icon={Radio}
        title="Where are you going live?"
        actions={
          <AddDestinationMenu
            align="start"
            trigger={(toggle) => (
              <Button variant="primary" size="sm" icon={Plus} onClick={toggle}>
                Add destination
              </Button>
            )}
          />
        }
      >
        Add YouTube, Twitch, Facebook, Kick or any RTMP server. Stream to all of them at once.
      </EmptyState>
    );
  }

  return (
    <ul className="flex flex-col gap-1 p-2">
      {destinations.map((d) => (
        <li
          key={d.id}
          className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.03]"
        >
          <PlatformMark platform={d.platform} size={28} />
          <button
            type="button"
            onClick={() => openSettings('destinations')}
            className="min-w-0 flex-1 text-left"
          >
            <div className="truncate text-[13px] font-medium">{d.name}</div>
            <div className="flex items-center gap-1.5 text-[11.5px] text-ink-3">
              <span
                className={
                  d.enabled ? 'size-1.5 rounded-full bg-ok' : 'size-1.5 rounded-full bg-ink-3'
                }
              />
              {d.enabled ? 'Ready' : 'Off'}
              {d.name !== PLATFORMS[d.platform].name && ` · ${PLATFORMS[d.platform].name}`}
            </div>
          </button>
          <Switch
            size="sm"
            checked={d.enabled}
            label={`Stream to ${d.name}`}
            onChange={(enabled) => update(d.id, { enabled })}
          />
        </li>
      ))}
    </ul>
  );
}

export function DestinationsActions() {
  return (
    <AddDestinationMenu
      trigger={(toggle) => (
        <IconButton icon={Plus} label="Add destination" size="sm" onClick={toggle} />
      )}
    />
  );
}
