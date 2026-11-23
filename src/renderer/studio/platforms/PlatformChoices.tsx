import { MenuItem, MenuLabel } from '../components/Popover';
import { PlatformMark } from '../components/PlatformMark';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { PLATFORM_IDS, PLATFORMS } from './platforms';

/** Up to this many destinations stream at once (StreamSettingsSchema). */
export const MAX_DESTINATIONS = 8;

/** Every platform, as menu items; picking one opens the popup to add it. */
export function PlatformChoices({ onPicked, label }: { onPicked: () => void; label: string }) {
  const full = useStudioStore((s) => s.destinations.length >= MAX_DESTINATIONS);
  const open = useUiStore((s) => s.openDestinationDialog);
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
            onPicked();
            open({ platform: p });
          }}
        />
      ))}
    </>
  );
}
