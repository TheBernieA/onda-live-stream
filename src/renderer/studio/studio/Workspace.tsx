import { DockZone } from '../docks/DockZone';
import { PreviewStage } from './PreviewStage';

/** The studio: docks left and right, the picture in the middle, docks under it. */
export function Workspace() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2 pr-2 pb-2">
      <DockZone zone="left" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <PreviewStage />
        <DockZone zone="bottom" />
      </div>
      <DockZone zone="right" />
    </div>
  );
}
