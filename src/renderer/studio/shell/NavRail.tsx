import type { ReactNode } from 'react';
import { BookOpen, LayoutDashboard, Radio, Settings2, type LucideIcon } from 'lucide-react';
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
      <RailItem
        icon={Settings2}
        label="Settings"
        active={inSettings && section !== 'destinations' && section !== 'guide'}
        onClick={() =>
          openSettings(section === 'destinations' || section === 'guide' ? 'output' : section)
        }
      />
      <div className="flex-1" />
      {!inSettings && <DocksMenu />}
      <RailItem
        icon={BookOpen}
        label="Guide"
        active={inSettings && section === 'guide'}
        onClick={() => openSettings('guide')}
      />
    </nav>
  );
}

export function RailItem({
  icon: Icon,
  label,
  active,
  onClick,
  children,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClick: () => void;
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
      {active && (
        <span className="accent-gradient absolute top-2.5 -left-2 h-5 w-[3px] rounded-full" />
      )}
      <Icon size={18} strokeWidth={1.9} />
      {children}
    </button>
  );
}
