import { KeyRound, Plus, Trash } from 'lucide-react';
import { Badge } from '../components/Badge';
import { Button, IconButton } from '../components/Button';
import { TextInput } from '../components/Field';
import { PlatformMark } from '../components/PlatformMark';
import { Switch } from '../components/Switch';
import { AddDestinationMenu, MAX_DESTINATIONS } from '../platforms/AddDestinationMenu';
import { PLATFORMS } from '../platforms/platforms';
import { useStudioStore } from '../state/studio';
import { PageHeader } from './parts';

export function DestinationsSection() {
  const destinations = useStudioStore((s) => s.destinations);
  const update = useStudioStore((s) => s.updateDestination);
  const remove = useStudioStore((s) => s.removeDestination);
  return (
    <>
      <PageHeader title="Destinations">
        Where your stream goes. Every destination that’s on gets the same stream at the same time,
        and if one drops the others carry on. Up to eight.
      </PageHeader>
      <div className="mb-4 flex justify-end">
        <AddDestinationMenu
          trigger={(toggle) => (
            <Button
              variant="primary"
              icon={Plus}
              onClick={toggle}
              disabled={destinations.length >= MAX_DESTINATIONS}
            >
              Add destination
            </Button>
          )}
        />
      </div>
      <ul className="flex flex-col gap-3">
        {destinations.map((d) => (
          <li key={d.id} className="rounded-2xl border border-line bg-panel p-4">
            <div className="flex items-center gap-3">
              <PlatformMark platform={d.platform} size={34} />
              <TextInput
                value={d.name}
                maxLength={60}
                aria-label="Destination name"
                onChange={(e) => e.target.value && update(d.id, { name: e.target.value })}
                className="max-w-64 flex-1 font-medium"
              />
              <span className="text-xs text-ink-3">{PLATFORMS[d.platform].blurb}</span>
              <div className="ml-auto flex items-center gap-3">
                <Switch
                  checked={d.enabled}
                  label={`Stream to ${d.name}`}
                  onChange={(enabled) => update(d.id, { enabled })}
                />
                <IconButton icon={Trash} label="Remove destination" onClick={() => remove(d.id)} />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-bg/50 px-3 py-2.5">
              <KeyRound size={15} className="text-ink-3" />
              <span className="flex-1 text-[12.5px] text-ink-3">
                {d.platform === 'srt' ? 'Receiver address' : 'Stream key'}: saved encrypted in your
                system keychain, never in a file.
              </span>
              <Badge>Soon</Badge>
            </div>
          </li>
        ))}
        {destinations.length === 0 && (
          <li className="rounded-2xl border border-dashed border-line-strong p-8 text-center text-[13px] text-ink-3">
            No destinations yet. Add one to get started.
          </li>
        )}
      </ul>
    </>
  );
}
