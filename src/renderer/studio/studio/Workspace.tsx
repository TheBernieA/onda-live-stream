import { DockZone } from '../docks/DockZone';
import { PreviewStage } from './PreviewStage';

/** The studio: the picture, docks under it, docks on the right (never the left). */
export function Workspace() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 gap-2 pr-2 pb-2">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <PreviewStage />
        <DockZone zone="bottom" />
      </div>
      <DockZone zone="right" />
    </div>
  );
}
