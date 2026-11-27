import type { ComponentType, ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '../components/Button';
import { useUiStore } from '../state/ui';
import { BackgroundPanel } from './BackgroundPanel';
import { CameraPanel } from './CameraPanel';
import type { Drawer as DrawerId } from './drawers';
import { MediaPanel } from './MediaPanel';
import { TextPanel } from './TextPanel';
import { VisualizerPanel } from './VisualizerPanel';

const PANELS: Record<DrawerId, ComponentType> = {
  cameras: CameraPanel,
  media: MediaPanel,
  text: TextPanel,
  visualizer: VisualizerPanel,
  background: BackgroundPanel,
};

/** The panel that opens beside the rail (Cameras, Media, Text), pushing the studio over. */
export function Drawer() {
  const drawer = useUiStore((s) => s.drawer);
  if (!drawer) return null;
  const Panel = PANELS[drawer];
  return <Panel />;
}

export function DrawerFrame({
  title,
  actions,
  children,
  footer,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const close = useUiStore((s) => s.closeDrawer);
  return (
    <aside
      aria-label={title}
      className="surface animate-pop mr-2 mb-2 flex w-[300px] shrink-0 flex-col overflow-hidden rounded-(--radius-panel)"
    >
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line pr-2 pl-4">
        <h2 className="text-[14px] font-semibold">{title}</h2>
        <div className="ml-auto flex items-center gap-1">
          {actions}
          <IconButton icon={X} label="Close" size="sm" onClick={close} />
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {footer}
    </aside>
  );
}
