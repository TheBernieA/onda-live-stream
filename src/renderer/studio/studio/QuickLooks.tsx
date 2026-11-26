import type { ReactNode } from 'react';
import { ArrowRight, Image, Wallpaper } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Popover } from '../components/Popover';
import { cn } from '../lib/cn';
import { BackgroundOptions } from '../backgrounds/BackgroundOptions';
import { LogoControls } from '../overlay/LogoControls';
import { sceneFor } from '../scenes/sceneModel';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';

/** Logo and background, changed right over the picture (the same controls as in Settings). */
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
      <Quick icon={Wallpaper} label="Background" on={background}>
        <BackgroundOptions />
      </Quick>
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
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className={cn(
            'flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[12px] font-medium transition',
            open
              ? 'border-accent/50 bg-white/[0.06] text-ink'
              : 'border-line text-ink-2 hover:bg-white/[0.04] hover:text-ink',
          )}
        >
          {thumb ?? <Icon size={13} />}
          {label}
          {on && <span className="size-1.5 rounded-full bg-ok" />}
        </button>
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
