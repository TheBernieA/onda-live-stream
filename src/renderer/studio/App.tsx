import { useEffect } from 'react';
import { TooltipLayer } from './components/TooltipLayer';
import { DestinationDialog } from './platforms/DestinationDialog';
import { AddSourceDialog } from './sources/AddSourceDialog';
import { SettingsPage } from './settings/SettingsPage';
import { ChannelsBar } from './shell/ChannelsBar';
import { NavRail } from './shell/NavRail';
import { StatusBar } from './shell/StatusBar';
import { Toasts } from './shell/Toasts';
import { TopBar } from './shell/TopBar';
import { usePrefsStore } from './state/prefs';
import { useUiStore } from './state/ui';
import { Workspace } from './studio/Workspace';

export function App() {
  const view = useUiStore((s) => s.view);
  const accent = usePrefsStore((s) => s.accent);

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <NavRail />
        {view === 'studio' ? (
          <div className="flex min-w-0 flex-1 flex-col">
            <ChannelsBar />
            <Workspace />
          </div>
        ) : (
          <SettingsPage />
        )}
      </div>
      <StatusBar />
      <DestinationDialog />
      <AddSourceDialog />
      <Toasts />
      <TooltipLayer />
    </div>
  );
}
