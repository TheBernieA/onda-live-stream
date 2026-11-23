import type { ReactNode } from 'react';
import { MenuItem, MenuLabel, Popover } from '../components/Popover';
import { useStudioStore } from '../state/studio';
import { PlatformMark } from '../components/PlatformMark';
import { PLATFORM_IDS, PLATFORMS } from './platforms';

/** "Add destination": every platform Onda streams to, in one menu. */
export function AddDestinationMenu({
  trigger,
  align = 'end',
}: {
  trigger: (toggle: () => void) => ReactNode;
  align?: 'start' | 'end';
}) {
  const add = useStudioStore((s) => s.addDestination);
  return (
    <Popover align={align} className="w-64" trigger={({ toggle }) => trigger(toggle)}>
      {(close) => (
        <>
          <MenuLabel>Stream to</MenuLabel>
          {PLATFORM_IDS.map((p) => (
            <MenuItem
              key={p}
              label={PLATFORMS[p].name}
              hint={PLATFORMS[p].blurb}
              trailing={<PlatformMark platform={p} size={22} />}
              onSelect={() => {
                add(p);
                close();
              }}
            />
          ))}
        </>
      )}
    </Popover>
  );
}
