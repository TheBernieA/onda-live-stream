import type { ReactNode } from 'react';
import {
  BookOpen,
  LayoutDashboard,
  MessagesSquare,
  PhoneCall,
  Radio,
  Settings2,
  type LucideIcon,
} from 'lucide-react';
import type { DockId } from '../layout/dockLayout';
import { useLayoutStore } from '../state/layout';
import { DRAWER_IDS, DRAWERS, type Drawer } from '../drawers/drawers';
import { cn } from '../lib/cn';
import { useUiStore } from '../state/ui';
import { DocksMenu } from './DocksMenu';

/** The left rail: where you are (studio, channels, settings) and help. */
export function NavRail() {
  const view = useUiStore((s) => s.view);
  const section = useUiStore((s) => s.section);
  const openStudio = useUiStore((s) => s.openStudio);
  const openSettings = useUiStore((s) => s.openSettings);
  const inSettings = view === 'settings';

  return (
    <nav aria-label="Onda" className="flex w-14 shrink-0 flex-col items-center gap-1 pt-1 pb-2">
      <RailItem icon={LayoutDashboard} label="Studio" active={!inSettings} onClick={openStudio} />
      <RailItem
        icon={Radio}
        label="Channels"
        active={inSettings && section === 'destinations'}
        onClick={() => openSettings('destinations')}
      />
      {DRAWER_IDS.filter((d) => DRAWERS[d].rail).map((d) => (
        <DrawerItem key={d} drawer={d} />
      ))}
      {!inSettings && (
        <>
          <span className="my-2 h-px w-6 bg-line" />
          <DockToggle id="chat" icon={MessagesSquare} label="Chat" />
          <DockToggle id="guests" icon={PhoneCall} label="Guests" />
        </>
      )}
      <div className="flex-1" />
      {!inSettings && <DocksMenu />}
      <RailItem
        icon={BookOpen}
        label="Guide"
        active={inSettings && section === 'guide'}
        onClick={() => openSettings('guide')}
      />
      <RailItem
        icon={Settings2}
        label="Settings"
        active={inSettings && section !== 'destinations' && section !== 'guide'}
        onClick={() =>
          openSettings(section === 'destinations' || section === 'guide' ? 'output' : section)
        }
      />
    </nav>
  );
}

/** Opens or closes a side panel (Cameras, Media, Text) beside the rail. */
function DrawerItem({ drawer }: { drawer: Drawer }) {
  const open = useUiStore((s) => s.view === 'studio' && s.drawer === drawer);
  const toggle = useUiStore((s) => s.toggleDrawer);
  const { icon, label } = DRAWERS[drawer];
  return <RailItem icon={icon} label={label} active={open} onClick={() => toggle(drawer)} />;
}

/** Show or hide a panel from the rail (lit while it's showing). */
function DockToggle({ id, icon, label }: { id: DockId; icon: LucideIcon; label: string }) {
  const shown = useLayoutStore((s) => !s.layout.hidden.includes(id));
  const show = useLayoutStore((s) => s.show);
  const hide = useLayoutStore((s) => s.hide);
  return (
    <RailItem
      icon={icon}
      label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
      active={shown}
      subtle
      onClick={() => (shown ? hide(id) : show(id))}
    />
  );
}

export function RailItem({
  icon: Icon,
  label,
  active,
  onClick,
  subtle = false,
  children,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClick: () => void;
  /** A toggle rather than a place: lit without the location marker. */
  subtle?: boolean;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      data-tip={label}
      data-tip-side="right"
      onClick={onClick}
      className={cn(
        'relative grid size-10 place-items-center rounded-xl transition duration-150',
        active
          ? 'bg-white/[0.07] text-ink shadow-(--edge)'
          : 'text-ink-3 hover:bg-white/[0.04] hover:text-ink',
      )}
    >
      {active && !subtle && (
        <span className="bg-accent absolute top-2.5 -left-2 h-5 w-[3px] rounded-full" />
      )}
      <Icon size={18} strokeWidth={1.9} />
      {children}
    </button>
  );
}
