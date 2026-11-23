import { ArrowLeft, Circle, Settings2 } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { cn } from '../lib/cn';
import { useUiStore } from '../state/ui';
import { ChannelsMenu } from './ChannelsMenu';
import { DocksMenu } from './DocksMenu';
import { GoLive } from './GoLive';
import { LiveTitle } from './LiveTitle';
import { Wordmark } from './Wordmark';

const mac = window.onda.platform === 'darwin';

/**
 * The window's title bar (drag to move the window): brand, the live title, and the controls for
 * going live. Room is left for the Mac's traffic lights or Windows' caption buttons.
 */
export function TopBar() {
  const view = useUiStore((s) => s.view);
  const openSettings = useUiStore((s) => s.openSettings);
  const openStudio = useUiStore((s) => s.openStudio);
  const notify = useUiStore((s) => s.notify);

  return (
    <header
      className={cn(
        'drag-region flex h-[52px] shrink-0 items-center gap-3 px-3',
        mac ? 'pl-[84px]' : 'pr-[148px]',
      )}
    >
      <Wordmark />
      {view === 'studio' ? (
        <>
          <ChannelsMenu />
          <div className="flex flex-1 justify-center">
            <LiveTitle />
          </div>
          <div className="flex items-center gap-1.5">
            <DocksMenu />
            <IconButton icon={Settings2} label="Settings" onClick={() => openSettings()} />
            <div className="mx-1 h-5 w-px bg-line" />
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
        </>
      ) : (
        <>
          <div className="flex-1" />
          <Button variant="ghost" icon={ArrowLeft} onClick={openStudio}>
            Back to studio
          </Button>
        </>
      )}
    </header>
  );
}
