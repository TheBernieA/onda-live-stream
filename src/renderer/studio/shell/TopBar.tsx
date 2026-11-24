import { CoverButton } from '../cover/CoverButton';
import { cn } from '../lib/cn';
import { ChannelsStrip } from './ChannelsBar';
import { GoLive } from './GoLive';
import { RecordButton, SessionState } from './SessionControls';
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
        <RecordButton />
        <GoLive />
      </div>
    </header>
  );
}
