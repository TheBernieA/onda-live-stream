import { useEffect } from 'react';
import { DestinationDialog } from './platforms/DestinationDialog';
import { SettingsPage } from './settings/SettingsPage';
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
        {view === 'studio' ? <Workspace /> : <SettingsPage />}
      </div>
      <StatusBar />
      <DestinationDialog />
      <Toasts />
    </div>
  );
}
