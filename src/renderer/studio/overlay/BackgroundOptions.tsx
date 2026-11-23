import { Aperture, Blend, ImagePlus, Users } from 'lucide-react';
import { SoonGrid, SoonPanel } from '../components/SoonPanel';

/** Green screen and background replacement (on its way). */
export function BackgroundOptions() {
  return (
    <SoonPanel feature="background">
      <SoonGrid
        items={[
          { icon: Aperture, label: 'Blur' },
          { icon: Users, label: 'Remove' },
          { icon: ImagePlus, label: 'Replace' },
          { icon: Blend, label: 'Chroma key' },
        ]}
      />
    </SoonPanel>
  );
}
