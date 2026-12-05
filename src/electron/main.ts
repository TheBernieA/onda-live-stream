import { existsSync } from 'node:fs';
import { showSplash } from './splash';
import { cleanupTempFiles } from './atomic';
import { DeskLink } from './desk/deskLink';
import { app, BrowserWindow, powerSaveBlocker, shell } from 'electron';
import { join } from 'node:path';
import { configureFfmpeg } from '../engine/ffmpeg';
import { consoleLogger } from '../engine/logger';
import { Accounts } from './accounts/accounts';
import { GOOGLE } from './accounts/google';
import { KeyChannels } from './youtube/keyChannels';
import { LogFile } from './logFile';
import { MainProfile } from './mainProfile';
import { StallWatch } from './stallWatch';
import { openLoopback } from './accounts/loopback';
import { ChatHub } from './chat/chatHub';
import { LiveInfoService } from './liveInfo/liveInfo';
import { thumbnailFrom } from './liveInfo/thumbnail';
import { ProgramWindow } from './programWindow';
import { Session } from './session';
import { LiveStatsService } from './youtube/liveStats';
import { AutoBroadcast } from './youtube/autoBroadcast';
import { FacebookAccounts } from './facebook/accounts';
import { FacebookLive } from './facebook/liveVideos';
import { FacebookStats } from './facebook/liveStats';
import { registerIpc, streamKeyName } from './ipc';
import { Channels, type ChatEvent } from './ipcContract';
import { MediaLibrary } from './media/mediaLibrary';
import { APP_ORIGIN, handleAppScheme, registerSchemes } from './appProtocol';
import { handleMediaScheme } from './media/mediaProtocol';
import { SecretStore } from './secretStore';
import { installDevCsp, installGuards, secureWebPreferences } from './security/hardening';

/** Platform calls give up after this long (a hung request would stall its poller for minutes). */
const FETCH_TIMEOUT_MS = 20_000;
const timedFetch = ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
  fetch(input, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })) as typeof fetch;
import { isTrustedPageUrl } from './security/trust';

/** The top bar's height; the page draws its own title bar to match (see TopBar.tsx). */
const TITLE_BAR_HEIGHT = 52;
const BACKGROUND = '#07070a';

/** The log on disk too (redacted lines only), so a stream can be looked into afterwards. */
const logFile = new LogFile();
const log = consoleLogger('main', (line) => logFile.write(line));
const here = import.meta.dirname;
const rendererDir = join(here, '../renderer');

const isOurPage = (url: string | undefined): boolean =>
  isTrustedPageUrl(url, process.env.ELECTRON_RENDERER_URL, `${APP_ORIGIN}/`);

/** The studio window; `onGone` runs when it closes or its page crashes. */
function createStudioWindow(onGone: () => void): BrowserWindow {
  const mac = process.platform === 'darwin';
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1100,
    minHeight: 680,
    show: false,
    backgroundColor: BACKGROUND,
    title: 'Onda',
    // The studio draws its own title bar: traffic lights inset on the Mac, overlay buttons on Windows.
    titleBarStyle: 'hidden',
    ...(mac
      ? { trafficLightPosition: { x: 18, y: 18 } }
      : {
          titleBarOverlay: { color: BACKGROUND, symbolColor: '#a1a1aa', height: TITLE_BAR_HEIGHT },
        }),
    webPreferences: secureWebPreferences(join(here, '../preload/studio.cjs')),
  });
  win.once('ready-to-show', () => win.show());
  win.on('closed', onGone);
  win.webContents.on('render-process-gone', onGone);

  const dev = process.env.ELECTRON_RENDERER_URL;
  if (dev) void win.loadURL(`${dev}/studio/index.html`);
  else void win.loadURL(`${APP_ORIGIN}/studio/index.html`);
  return win;
}

/** main → page events, only to Onda's own pages. */
function postToPages(channel: string, payload?: unknown): void {
  for (const win of BrowserWindow.getAllWindows())
    if (isOurPage(win.webContents.getURL())) win.webContents.send(channel, payload);
}

/**
 * The studio window. Not getAllWindows()[0]: the hidden stream window is a window too, so it
 * could be that one, and it keeps "every window closed" from ever happening while live.
 */
let studioWin: BrowserWindow | null = null;

/** Back to Onda after signing in in the browser. */
function focusApp(): void {
  const win = studioWin;
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  if (process.platform === 'darwin') app.focus({ steal: true });
  win.focus();
}

app.setName('Onda');
registerSchemes();
// The stream is drawn in a hidden window: Chromium would treat it as a background page and,
// on Windows, lower its process priority (backgroundThrottling covers its timers, not that).
app.commandLine.appendSwitch('disable-renderer-backgrounding');
void app.whenReady().then(() => {
  // Running from the source (pnpm dev): the Dock would show Electron's icon, since ours is only
  // built into the installed app. Show Onda's.
  const devIcon = join(app.getAppPath(), 'build', 'icon.png');
  if (!app.isPackaged && process.platform === 'darwin' && existsSync(devIcon))
    app.dock?.setIcon(devIcon);
  // First thing on screen: the splash, until the studio shows.
  const splash = showSplash();
  // Half-written settings files from a crash mid-write.
  void cleanupTempFiles(app.getPath('userData'));
  log.info('Onda started', {
    version: app.getVersion(),
    log: logFile.open(join(app.getPath('userData'), 'logs')),
  });
  handleAppScheme(rendererDir);
  installGuards(log, isOurPage);
  installDevCsp();
  // The packaged app carries its ffmpeg in Resources/resources/ffmpeg (electron-builder's
  // extraResources); from the source, the engine finds resources/ffmpeg/<platform>-<arch>.
  configureFfmpeg({
    dataDir: app.getPath('userData'),
    shippedDir: app.isPackaged ? join(process.resourcesPath, 'resources', 'ffmpeg') : null,
  });
  const media = new MediaLibrary(join(app.getPath('userData'), 'media-library.json'));
  handleMediaScheme(media, (origin) => isOurPage(`${origin}/`));
  const secrets = new SecretStore(join(app.getPath('userData'), 'secrets.json'));
  // Facebook: Login for Devices with the app's ID and client token (never the App Secret).
  const fbAppId = import.meta.env.MAIN_VITE_FACEBOOK_APP_ID?.trim();
  const fbClientToken = import.meta.env.MAIN_VITE_FACEBOOK_CLIENT_TOKEN?.trim();
  const facebook = new FacebookAccounts({
    secrets,
    fetch: timedFetch,
    app: fbAppId && fbClientToken ? { appId: fbAppId, clientToken: fbClientToken } : null,
    openBrowser: (url) => shell.openExternal(url),
    onCode: (c) => postToPages(Channels.accountCode, c),
    log: log.child('facebook'),
  });
  const facebookLive = new FacebookLive({
    pageToken: (id) => facebook.pageToken(id).catch(() => null),
    fetch: timedFetch,
    post: (r) => postToPages(Channels.facebookLive, r),
    log: log.child('facebook-live'),
  });
  const accounts = new Accounts({
    secrets,
    fetch: timedFetch,
    openLoopback,
    openBrowser: (url) => shell.openExternal(url),
    focusApp,
    log: log.child('accounts'),
    google: {
      clientId: GOOGLE.clientId,
      clientSecret: import.meta.env.MAIN_VITE_GOOGLE_CLIENT_SECRET,
    },
    facebook,
  });
  const keyChannels = new KeyChannels({
    channels: () => accounts.channels('youtube'),
    accessToken: (id) => accounts.accessToken('youtube', id),
    dropToken: (id) => accounts.dropAccess('youtube', id),
    getKey: (id) => secrets.get(streamKeyName(id)),
    saveKey: (id, key) => secrets.set(streamKeyName(id), key),
    fetch: timedFetch,
    log: log.child('key-channels'),
  });
  accounts.onChange(() => keyChannels.invalidate());
  /** The connected channel the first of these destinations' keys opens. */
  const channelOfFirst = async (ids: string[]): Promise<string | null> => {
    for (const id of ids) {
      const found = await keyChannels.ofDestination(id).catch(() => null);
      if (found?.state === 'channel') return found.id;
    }
    return null;
  };
  const chat = new ChatHub({
    channelFor: (_platform, ids) => channelOfFirst(ids),
    accounts,
    fetch: timedFetch,
    post: (e: ChatEvent) => postToPages(Channels.chatEvent, e),
    log: log.child('chat'),
    facebook: {
      videos: () => facebookLive.liveVideos(),
      pageToken: (id) => facebook.pageToken(id).catch(() => null),
    },
  });
  accounts.onChange(() => postToPages(Channels.accountsChanged));
  const dev = process.env.ELECTRON_RENDERER_URL;
  const program = new ProgramWindow({
    preload: join(here, '../preload/program.cjs'),
    url: dev ? `${dev}/program/index.html` : `${APP_ORIGIN}/program/index.html`,
    isOurPage,
    log: log.child('program'),
  });
  // The YouTube event for each key Onda goes live on (made when the key has none).
  const autoBroadcast = new AutoBroadcast({
    channels: (ids) =>
      Promise.all(
        ids.map((id) => keyChannels.ofDestination(id).catch(() => ({ state: 'unknown' as const }))),
      ),
    accessToken: (id) => accounts.accessToken('youtube', id),
    fetch: timedFetch,
    post: (r) => postToPages(Channels.youtubeEvent, r),
    log: log.child('youtube-event'),
  });
  endYouTubeEvents = () =>
    Promise.all([autoBroadcast.finish(), facebookLive.finish()]).then(() => undefined);
  discardFacebookDrafts = () => (facebookLive.hasDrafts ? facebookLive.discardDrafts() : null);
  const facebookStats = new FacebookStats({
    videos: () => facebookLive.liveVideos(),
    pageToken: (id) => facebook.pageToken(id).catch(() => null),
    fetch: timedFetch,
    post: (s) => postToPages(Channels.liveStats, s),
    log: log.child('facebook-stats'),
  });
  const liveStats = new LiveStatsService({
    onUnbound: (channel, streamId) => autoBroadcast.heal(channel, streamId),
    channels: () =>
      Promise.all(
        (session?.streamingTo('youtube') ?? []).map((id) =>
          keyChannels.ofDestination(id).catch(() => ({ state: 'unknown' as const })),
        ),
      ),
    accessToken: (id) => accounts.accessToken('youtube', id),
    dropToken: (id) => accounts.dropAccess('youtube', id),
    fetch: timedFetch,
    post: (s) => postToPages(Channels.liveStats, s),
    log: log.child('live-stats'),
  });
  // While a stream or recording runs: log main-process stalls with their cause, and (developers,
  // ONDA_PROFILE_MAIN=1) record a CPU profile of main for the session.
  const stalls = new StallWatch(log.child('stall'));
  // While a stream or recording runs, macOS mustn't nap Onda (App Nap throttles its timers when
  // the window is covered: logged live as 330–350 ms stalls, each a glitch in the sound) or
  // put the computer to sleep. The screen may still sleep.
  let awake: number | null = null;
  const keepAwake = (on: boolean): void => {
    if (on && awake === null) {
      awake = powerSaveBlocker.start('prevent-app-suspension');
      log.info('keeping the computer awake while live');
    } else if (!on && awake !== null) {
      powerSaveBlocker.stop(awake);
      awake = null;
    }
  };
  const profile = MainProfile.enabled()
    ? new MainProfile(join(app.getPath('userData'), 'logs'), log.child('profile'))
    : null;
  let wasStreaming = false;
  session = new Session({
    program,
    // A Facebook Page's live video brings its own key (this session only); else the saved key.
    getKey: async (id) => facebookLive.keyFor(id) ?? (await secrets.get(streamKeyName(id))),
    videosDir: app.getPath('videos'),
    post: (status) => {
      if (status.state === 'idle') {
        stalls.stop();
        keepAwake(false);
        void profile?.stop();
      } else {
        stalls.start();
        keepAwake(true);
        void profile?.start();
      }
      postToPages(Channels.sessionStatus, status);
      // The stream ended (not a restart or reconnect): end the YouTube events Onda made for it.
      if (wasStreaming && !status.streaming) {
        void autoBroadcast.finish();
        void facebookLive.finish();
      }
      wasStreaming = status.streaming;
      // Through a restart ('starting' again) too, so the readings don't blink off.
      const onAir = status.streaming && (status.state === 'live' || status.state === 'starting');
      liveStats.follow(onAir && (session?.streamingTo('youtube').length ?? 0) > 0);
      facebookStats.follow(onAir && (session?.streamingTo('facebook').length ?? 0) > 0);
    },
    log: log.child('session'),
  });
  const liveInfo = new LiveInfoService({
    channels: (ids) =>
      Promise.all(
        ids.map((id) => keyChannels.ofDestination(id).catch(() => ({ state: 'unknown' as const }))),
      ),
    accessToken: (id) => accounts.accessToken('youtube', id),
    fetch: timedFetch,
    thumbnail: async (id) => {
      const found = await media.resolve(id);
      return found ? thumbnailFrom(found.path) : null;
    },
    log: log.child('live-info'),
  });
  // The sound desk link (OSC): no socket until the creator reads or sends something.
  const desk = new DeskLink(log.child('desk'));
  app.on('will-quit', () => desk.close());
  registerIpc({
    isOurPage,
    media,
    secrets,
    accounts,
    chat,
    keyChannels,
    session,
    autoBroadcast,
    facebook,
    facebookLive,
    liveInfo,
    desk,
    log: log.child('ipc'),
  });
  // The page stops following chat when its panel closes; if the window closes or its page
  // crashes first, main stops it (the API allowance is spent per poll).
  const stopChat = (): void => void chat.watch(false);
  const openStudio = (): void => {
    const win = createStudioWindow(stopChat);
    studioWin = win;
    win.on('closed', () => {
      if (studioWin === win) studioWin = null;
      // Windows and Linux: closing the studio quits, even while the hidden stream window runs.
      if (process.platform !== 'darwin') app.quit();
    });
  };
  openStudio();
  if (studioWin) splash.closeWhenShown(studioWin);
  app.on('activate', () => {
    if (!studioWin) openStudio();
  });
});

/** The live session (set once the app is ready). */
let session: Session | null = null;

/** Ends the YouTube events Onda made for the stream (set once the app is ready). */
let endYouTubeEvents: (() => Promise<void>) | null = null;
/** Deletes the Facebook drafts that never went live; null when there are none. */
let discardFacebookDrafts: (() => Promise<void> | null) | null = null;
/** At most this long to finish up before quitting anyway. */
const QUIT_GRACE_MS = 8000;

// Quitting while live or recording: let ffmpeg finish the file and end the YouTube events Onda
// made (they don't end by themselves), then quit.
let finishing = false;
app.on('before-quit', (e) => {
  const s = session?.current;
  const running = Boolean(session && (s?.recording || s?.streaming));
  const drafts = discardFacebookDrafts?.() ?? null;
  if (finishing || (!running && !drafts)) return;
  e.preventDefault();
  finishing = true;
  const done = Promise.all([
    running ? session?.shutdown() : null,
    running ? endYouTubeEvents?.() : null,
    drafts,
  ]);
  const grace = new Promise((r) => setTimeout(r, QUIT_GRACE_MS));
  void Promise.race([done, grace]).finally(() => app.quit());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
