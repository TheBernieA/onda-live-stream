import { useEffect } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { FloatingChannelWindow } from './mixer/channel/ChannelWindow';
import { CoverMusic } from './cover/CoverMusic';
import { TooltipLayer } from './components/TooltipLayer';
import { DestinationDialog } from './platforms/DestinationDialog';
import { AddSourceDialog } from './sources/AddSourceDialog';
import { SettingsPage } from './settings/SettingsPage';
import { Drawer } from './drawers/Drawer';
import { BackgroundAudio } from './shell/BackgroundAudio';
import { NavRail } from './shell/NavRail';
import { StatusBar } from './shell/StatusBar';
import { Toasts } from './shell/Toasts';
import { TopBar } from './shell/TopBar';
import { usePrefsStore } from './state/prefs';
import { useUiStore } from './state/ui';
import { Workspace } from './studio/Workspace';
import { guardSelection } from './state/selectionGuard';
import { showCameraOnOpen } from './scenes/showCameraOnOpen';
import { followFacebookLive, followLiveStats, followYouTubeEvents } from './state/liveStats';
import { startFollowRunner } from './follow/runner';
import { useApplyLiveInfo } from './shell/useApplyLiveInfo';
import { useSessionProblems, useYouTubeProblems } from './shell/useSessionProblems';
import { followRelief } from './state/relief';
import { followSession } from './state/session';
import { startProgramFeed } from './program/feed';
import { startPlaybackSync } from './media/playbackSync';
import { startChannelDestinations } from './platforms/channelDestinations';

export function App() {
  const view = useUiStore((s) => s.view);
  const accent = usePrefsStore((s) => s.accent);

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);
  useEffect(() => guardSelection(), []);
  // The stream window is told what Live shows and plays; the session's status comes back.
  useEffect(() => startPlaybackSync(), []);
  useEffect(() => startChannelDestinations(), []);
  useEffect(() => startProgramFeed(window.onda.program.push), []);
  useEffect(() => followSession(), []);
  useEffect(() => followRelief(), []);
  useEffect(() => followLiveStats(), []);
  useEffect(() => followYouTubeEvents(), []);
  useEffect(() => followFacebookLive(), []);
  // Follow me: studio only (the stream window just shows the framing it sends).
  useEffect(() => startFollowRunner(), []);
  useEffect(() => void showCameraOnOpen(), []);
  useSessionProblems();
  useYouTubeProblems();
  useApplyLiveInfo();

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <NavRail />
        {view === 'studio' ? (
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex min-h-0 flex-1">
              <Drawer />
              <Workspace />
            </div>
          </div>
        ) : (
          <SettingsPage />
        )}
      </div>
      <StatusBar />
      <DestinationDialog />
      <AddSourceDialog />
      <FloatingChannelWindow />
      <ConfirmDialog />
      <CoverMusic />
      <Toasts />
      <TooltipLayer />
      <BackgroundAudio />
    </div>
  );
}
