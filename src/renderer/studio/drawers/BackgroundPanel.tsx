import { BackgroundOptions } from '../backgrounds/BackgroundOptions';
import { DrawerFrame } from './Drawer';

/**
 * Backgrounds beside the rail (the preview's Background button), so Preview and Live stay in
 * sight while choosing.
 */
export function BackgroundPanel() {
  return (
    <DrawerFrame title="Background">
      <BackgroundOptions />
    </DrawerFrame>
  );
}
