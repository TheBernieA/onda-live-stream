import { ChevronDown, Plus, Settings2 } from 'lucide-react';
import { MenuItem, MenuLabel, Popover } from '../components/Popover';
import { PlatformMark } from '../components/PlatformMark';
import { Switch } from '../components/Switch';
import { cn } from '../lib/cn';
import { PlatformChoices } from '../platforms/PlatformChoices';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';

/**
 * Your channels, from the top bar: what you're streaming to (switch each on or off) and every
 * platform you can add, in one dropdown.
 */
export function ChannelsMenu() {
  const destinations = useStudioStore((s) => s.destinations);
  const update = useStudioStore((s) => s.updateDestination);
  const openSettings = useUiStore((s) => s.openSettings);
  const openDialog = useUiStore((s) => s.openDestinationDialog);
  const on = destinations.filter((d) => d.enabled);

  return (
    <Popover
      className="max-h-[75vh] w-72 overflow-y-auto"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            'no-drag flex h-8 items-center gap-2 rounded-[10px] border px-2.5 text-[13px] font-medium transition',
            open
              ? 'border-accent/60 bg-raised'
              : 'border-line bg-raised/60 hover:border-line-strong hover:bg-raised',
          )}
        >
          {destinations.length === 0 ? (
            <>
              <Plus size={15} className="text-accent" />
              Add channel
            </>
          ) : (
            <>
              <span className="flex -space-x-1.5">
                {(on.length ? on : destinations).slice(0, 4).map((d) => (
                  <PlatformMark
                    key={d.id}
                    platform={d.platform}
                    size={18}
                    className="ring-2 ring-raised"
                  />
                ))}
              </span>
              <span className="text-ink-2">
                {on.length} of {destinations.length} on
              </span>
            </>
          )}
          <ChevronDown
            size={14}
            className={cn('text-ink-3 transition-transform', open && 'rotate-180')}
          />
        </button>
      )}
    >
      {(close) => (
        <>
          {destinations.length > 0 && (
            <>
              <MenuLabel>Your channels</MenuLabel>
              {destinations.map((d) => (
                <div key={d.id} className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-1.5">
                  <PlatformMark platform={d.platform} size={22} />
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      openDialog({ id: d.id });
                    }}
                    className="min-w-0 flex-1 truncate text-left text-[13px] hover:text-accent"
                  >
                    {d.name}
                  </button>
                  <Switch
                    size="sm"
                    checked={d.enabled}
                    label={`Stream to ${d.name}`}
                    onChange={(enabled) => update(d.id, { enabled })}
                  />
                </div>
              ))}
              <div className="my-1 h-px bg-line" />
            </>
          )}
          <PlatformChoices onPicked={close} label="Add a channel" />
          <div className="my-1 h-px bg-line" />
          <MenuItem
            icon={Settings2}
            label="Manage channels"
            hint="Names, stream keys, title sync"
            onSelect={() => {
              openSettings('destinations');
              close();
            }}
          />
        </>
      )}
    </Popover>
  );
}
