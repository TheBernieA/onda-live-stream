import { Eye, Radio } from 'lucide-react';
import { Button } from '../components/Button';
import { useStudioStore } from '../state/studio';
import type { PlaceTarget } from './usePlaceItem';

/** "Preview" (to Edit, in studio mode) and "Go live", side by side, for anything a panel adds. */
export function PlaceButtons({
  onPlace,
  disabled,
}: {
  onPlace: (to: PlaceTarget) => void;
  disabled?: boolean;
}) {
  const studioMode = useStudioStore((s) => s.studioMode);
  return (
    <div className="flex gap-2">
      {studioMode && (
        <Button icon={Eye} className="flex-1" disabled={disabled} onClick={() => onPlace('edit')}>
          Preview
        </Button>
      )}
      <Button
        variant="live"
        icon={Radio}
        className="flex-1"
        disabled={disabled}
        onClick={() => onPlace('live')}
      >
        Go live
      </Button>
    </div>
  );
}
