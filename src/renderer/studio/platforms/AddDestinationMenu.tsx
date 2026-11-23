import type { ReactNode } from 'react';
import { MenuItem, MenuLabel, Popover } from '../components/Popover';
import { PlatformMark } from '../components/PlatformMark';
import { useStudioStore } from '../state/studio';
import { PLATFORM_IDS, PLATFORMS } from './platforms';

/** Up to this many destinations stream at once (StreamSettingsSchema). */
export const MAX_DESTINATIONS = 8;

/** Every platform Onda streams to, as menu items; picking one adds it as a destination. */
export function PlatformChoices({
  onPicked,
  label = 'Stream to',
}: {
  onPicked: () => void;
  label?: string;
}) {
  const add = useStudioStore((s) => s.addDestination);
  const full = useStudioStore((s) => s.destinations.length >= MAX_DESTINATIONS);
  return (
    <>
      <MenuLabel>{full ? `${label} · up to ${MAX_DESTINATIONS}` : label}</MenuLabel>
      {PLATFORM_IDS.map((p) => (
        <MenuItem
          key={p}
          label={PLATFORMS[p].name}
          hint={PLATFORMS[p].blurb}
          disabled={full}
          trailing={<PlatformMark platform={p} size={22} />}
          onSelect={() => {
            add(p);
            onPicked();
          }}
        />
      ))}
    </>
  );
}

/** "Add destination": a menu of every platform. */
export function AddDestinationMenu({
  trigger,
  align = 'end',
}: {
  trigger: (toggle: () => void) => ReactNode;
  align?: 'start' | 'end';
}) {
  return (
    <Popover align={align} className="w-64" trigger={({ toggle }) => trigger(toggle)}>
      {(close) => <PlatformChoices onPicked={close} />}
    </Popover>
  );
}
