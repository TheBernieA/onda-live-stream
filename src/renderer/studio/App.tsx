import { useEffect } from 'react';
import { DestinationDialog } from './platforms/DestinationDialog';
import { SettingsPage } from './settings/SettingsPage';
import { usePrefsStore } from './state/prefs';
import { useUiStore } from './state/ui';
import { Toasts } from './shell/Toasts';
import { TopBar } from './shell/TopBar';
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
      {view === 'studio' ? <Workspace /> : <SettingsPage />}
      <DestinationDialog />
      <Toasts />
    </div>
  );
}
