import { Circle } from 'lucide-react';
import { Button } from '../components/Button';
import { CoverButton } from '../cover/CoverButton';
import { useCoverStore } from '../state/cover';
import { cn } from '../lib/cn';
import { useUiStore } from '../state/ui';
import { ChannelsStrip } from './ChannelsBar';
import { GoLive } from './GoLive';
import { LiveTitle } from './LiveTitle';
import { Wordmark } from './Wordmark';
import { Divider } from '../components/Divider';

const mac = window.onda.platform === 'darwin';

/**
 * The window's title bar (drag to move the window): brand, your channels (they slide out from
 * their button), then the live title, the session's state and the controls for going live. Room is left for the Mac's
 * traffic lights or Windows' caption buttons.
 */
export function TopBar() {
  const notify = useUiStore((s) => s.notify);
  return (
    <header
      className={cn(
        'drag-region flex h-[52px] shrink-0 items-center gap-3 px-3',
        mac ? 'pl-[86px]' : 'pr-[148px]',
      )}
    >
      <Wordmark />
      <Divider className="h-5 bg-line" />
      {/* The channels take what room there is; the rest of the bar is a handle to move the window. */}
      <div className="flex min-w-0 flex-1 items-center">
        <ChannelsStrip />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <LiveTitle />
        <SessionState />
        <CoverButton />
        <Button
          icon={Circle}
          onClick={() =>
            notify({
              tone: 'soon',
              title: 'Recording is almost here',
              body: 'It arrives together with going live.',
            })
          }
        >
          Record
        </Button>
        <GoLive />
      </div>
    </header>
  );
}

/** Offline, live or recording, at a glance (with timers once the session is connected). */
function SessionState() {
  const covered = useCoverStore((s) => s.on);
  if (covered) {
    return (
      <div className="no-drag flex h-8 items-center gap-2 rounded-full border border-warn/50 bg-warn/15 px-3 text-[11px] font-semibold tracking-wider text-warn">
        <span className="size-1.5 rounded-full bg-warn" />
        COVERED
      </div>
    );
  }
  return (
    <div className="no-drag flex h-8 items-center gap-2 rounded-full border border-line bg-white/[0.02] px-3 text-[11px] font-semibold tracking-wider text-ink-3">
      <span className="size-1.5 rounded-full bg-ink-3" />
      OFFLINE
    </div>
  );
}
