import type { ReactNode } from 'react';
import { ArrowRight, Image, Wallpaper } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Popover } from '../components/Popover';
import { cn } from '../lib/cn';
import { LogoControls } from '../overlay/LogoControls';
import { sceneFor } from '../scenes/sceneModel';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';

/**
 * Logo and background from the preview's header: the logo in a popover over the picture, the
 * background in its panel beside the rail (the same controls as in Settings).
 */
export function QuickLooks() {
  const logo = useStudioStore((s) => s.logo);
  // Lit when the scene being edited has a background or a camera with an effect.
  const background = useStudioStore((s) => {
    const id = sceneFor(s, 'edit');
    return (
      s.backgrounds[id] !== undefined ||
      (s.items[id] ?? []).some((i) => i.type === 'camera' && i.effect.mode !== 'none')
    );
  });
  return (
    <>
      <Quick
        icon={Image}
        label="Logo"
        on={logo.src !== null && logo.visible}
        thumb={
          logo.src ? (
            <img src={logo.src} alt="" className="size-4 rounded-[4px] object-contain" />
          ) : undefined
        }
      >
        <LogoControls />
      </Quick>
      <BackgroundButton on={background} />
    </>
  );
}

function Quick({
  icon: Icon,
  label,
  on,
  thumb,
  children,
}: {
  icon: LucideIcon;
  label: string;
  on: boolean;
  thumb?: ReactNode;
  children: ReactNode;
}) {
  const openSettings = useUiStore((s) => s.openSettings);
  return (
    <Popover
      align="end"
      className="max-h-[70vh] w-80 overflow-y-auto p-0"
      trigger={({ toggle, open }) => (
        <QuickButton open={open} on={on} onClick={toggle} label={label}>
          {thumb ?? <Icon size={13} />}
        </QuickButton>
      )}
    >
      {(close) => (
        <>
          {children}
          <button
            type="button"
            onClick={() => {
              close();
              openSettings('branding');
            }}
            className="flex w-full items-center justify-between border-t border-line px-4 py-2.5 text-xs text-ink-3 hover:text-ink"
          >
            Logo & background settings <ArrowRight size={13} />
          </button>
        </>
      )}
    </Popover>
  );
}

/** Background: opens (or closes) its panel beside the rail. */
function BackgroundButton({ on }: { on: boolean }) {
  const open = useUiStore((s) => s.view === 'studio' && s.drawer === 'background');
  const toggle = useUiStore((s) => s.toggleDrawer);
  return (
    <QuickButton open={open} on={on} onClick={() => toggle('background')} label="Background">
      <Wallpaper size={13} />
    </QuickButton>
  );
}

function QuickButton({
  open,
  on,
  onClick,
  label,
  children,
}: {
  open: boolean;
  on: boolean;
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={cn(
        'flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[12px] font-medium transition',
        open
          ? 'border-accent/50 bg-white/[0.06] text-ink'
          : 'border-line text-ink-2 hover:bg-white/[0.04] hover:text-ink',
      )}
    >
      {children}
      {label}
      {on && <span className="size-1.5 rounded-full bg-ok" />}
    </button>
  );
}
