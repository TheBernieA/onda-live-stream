import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  Channels,
  type AccountCode,
  type AccountPlatform,
  type FacebookLiveResult,
  type FacebookPage,
  type AccountStatus,
  type AppMetrics,
  type ChannelStreamKey,
  type KeyChannel,
  type ChatEvent,
  type ChatSendResult,
  type ConnectResult,
  type LiveInfo,
  type LiveInfoResult,
  type LiveStats,
  type YouTubeEventResult,
  type EncoderSupport,
  type DeskRead,
  type DeskResult,
  type DeskTargetArg,
  type DeskWritten,
  type PresetImport,
} from '../ipcContract';
import type { DeskProfile } from '../../engine/audio/deskSchema';
import type { Processing, ProcessingPreset } from '../../engine/audio/processingSchema';
import type { MediaItem } from '../mediaTypes';
import { listen } from './listen';
import type { SessionStartRequest } from '../sessionPlan';
import type { StreamStatus } from '../../engine/types';

/**
 * The studio window's API. Verbs only, never `ipcRenderer` (CLAUDE.md › Working rules). It grows
 * with the session (go live, record, status) and platform sign-in.
 */
const api = {
  /** The page lays out its title bar around the Mac's traffic lights or Windows' overlay buttons. */
  platform: process.platform,
  /** Which encoders work on this computer (null if main refused: not Onda's own page). */
  detectEncoders: (): Promise<EncoderSupport | null> =>
    ipcRenderer.invoke(Channels.detectEncoders) as Promise<EncoderSupport | null>,
  /** Open the system settings where desktop audio (system sound recording) is allowed. */
  openSoundPrivacy: (): Promise<boolean | null> =>
    ipcRenderer.invoke(Channels.openSoundPrivacy) as Promise<boolean | null>,
  /** Onda's CPU and memory use (null if refused). */
  appMetrics: (): Promise<AppMetrics | null> =>
    ipcRenderer.invoke(Channels.appMetrics) as Promise<AppMetrics | null>,
  /** The media library. The page gets ids and names, never paths. */
  media: {
    list: (): Promise<MediaItem[] | null> =>
      ipcRenderer.invoke(Channels.mediaList) as Promise<MediaItem[] | null>,
    /** Opens the system's file picker. */
    pick: (): Promise<MediaItem[] | null> =>
      ipcRenderer.invoke(Channels.mediaPick) as Promise<MediaItem[] | null>,
    /** Files dropped on the page. */
    add: (files: File[]): Promise<MediaItem[] | null> =>
      ipcRenderer.invoke(
        Channels.mediaAdd,
        files.map((f) => webUtils.getPathForFile(f)).filter(Boolean),
      ) as Promise<MediaItem[] | null>,
    remove: (id: string): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.mediaRemove, id) as Promise<boolean | null>,
  },
  /**
   * Stream keys: saved encrypted by main (OS keychain). The page can save one, ask which
   * destinations have one, or forget one; it can never read a key back.
   */
  streamKeys: {
    save: (id: string, key: string): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.saveStreamKey, { id, key }) as Promise<boolean | null>,
    saved: (ids: string[]): Promise<Record<string, boolean> | null> =>
      ipcRenderer.invoke(Channels.savedStreamKeys, ids) as Promise<Record<string, boolean> | null>,
    forget: (id: string): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.forgetStreamKey, id) as Promise<boolean | null>,
    /** Whose channel each destination's key opens (main compares; the keys stay there). */
    channels: (ids: string[]): Promise<Record<string, KeyChannel> | null> =>
      ipcRenderer.invoke(Channels.streamKeyChannels, ids) as Promise<Record<
        string,
        KeyChannel
      > | null>,
    /** A connected channel's stream keys, by name only. */
    ofChannel: (channelId: string): Promise<ChannelStreamKey[] | null> =>
      ipcRenderer.invoke(Channels.channelStreamKeys, channelId) as Promise<
        ChannelStreamKey[] | null
      >,
    /** Save one of a connected channel's keys for a destination (main fetches and saves it). */
    useChannelKey: (id: string, channelId: string, streamId: string): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.useChannelStreamKey, { id, channelId, streamId }) as Promise<
        boolean | null
      >,
  },
  /**
   * Platform accounts. Signing in happens in the system browser; the page learns the channel's
   * name (or why it stopped), never a token.
   */
  accounts: {
    connect: (platform: AccountPlatform): Promise<ConnectResult | null> =>
      ipcRenderer.invoke(Channels.accountConnect, platform) as Promise<ConnectResult | null>,
    cancel: (): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.accountCancel) as Promise<boolean | null>,
    status: (): Promise<AccountStatus | null> =>
      ipcRenderer.invoke(Channels.accountStatus) as Promise<AccountStatus | null>,
    disconnect: (platform: AccountPlatform, id: string): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.accountDisconnect, { platform, id }) as Promise<boolean | null>,
    /** Told when an account is connected, disconnected or dropped by its platform. */
    onChange: (cb: () => void): (() => void) => listen(Channels.accountsChanged, cb),
    /** The code to type while a sign-in waits for it (Facebook), or null when it stops. */
    onCode: (cb: (c: AccountCode | null) => void): (() => void) => listen(Channels.accountCode, cb),
  },
  /** Facebook: the Pages a destination can go live on, and what happened on going live. */
  facebook: {
    pages: (): Promise<FacebookPage[] | null> =>
      ipcRenderer.invoke(Channels.facebookPages) as Promise<FacebookPage[] | null>,
    onLive: (cb: (r: FacebookLiveResult) => void): (() => void) =>
      listen(Channels.facebookLive, cb),
  },
  /** The stream window: what Live shows and plays, part by part, as it changes. */
  program: {
    push: (part: unknown): void => ipcRenderer.send(Channels.programPush, part),
  },
  /** Going live and recording. Keys stay in main; the page sends which channels and settings. */
  session: {
    start: (req: SessionStartRequest): Promise<StreamStatus | null> =>
      ipcRenderer.invoke(Channels.sessionStart, req) as Promise<StreamStatus | null>,
    stop: (what: { stream: boolean; record: boolean }): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.sessionStop, what) as Promise<boolean | null>,
    /** Restart the stream one mode lighter for this session (false: it can't). */
    lighten: (): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.sessionLighten) as Promise<boolean | null>,
    /** Go back up one mode, towards the settings (false: it can't). */
    restore: (): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.sessionRestore) as Promise<boolean | null>,
    /** "Lighten by itself" switched: tell the running session too. */
    setAutoLighten: (on: boolean): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.sessionAutoLighten, on) as Promise<boolean | null>,
    onStatus: (cb: (s: StreamStatus) => void): (() => void) => listen(Channels.sessionStatus, cb),
  },
  /** The stream's title, description and thumbnail onto every connected channel. */
  liveInfo: {
    apply: (
      info: LiveInfo,
      destinations: string[],
      waitForBroadcast = false,
      facebook: { id: string; pageId: string }[] = [],
    ): Promise<LiveInfoResult[] | null> =>
      ipcRenderer.invoke(Channels.liveInfoApply, {
        info,
        destinations,
        facebook,
        waitForBroadcast,
      }) as Promise<LiveInfoResult[] | null>,
  },
  /** Live chat from every connected account. */
  chat: {
    /** Follow chat (while the Chat panel shows) or stop; the destinations' keys pick the channel. */
    watch: (on: boolean, destinations: string[] = []): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.chatWatch, { on, destinations }) as Promise<boolean | null>,
    /** Send to every chat that's live; says which took it. */
    send: (text: string): Promise<ChatSendResult | null> =>
      ipcRenderer.invoke(Channels.chatSend, text) as Promise<ChatSendResult | null>,
    onEvent: (cb: (e: ChatEvent) => void): (() => void) => listen(Channels.chatEvent, cb),
  },
  /** A digital sound desk over the network (OSC): its profile and address go with each call. */
  desk: {
    status: (
      t: DeskTargetArg,
    ): Promise<DeskResult<{ answering: boolean; error: string | null }> | null> =>
      ipcRenderer.invoke(Channels.deskStatus, t) as Promise<DeskResult<{
        answering: boolean;
        error: string | null;
      }> | null>,
    read: (target: DeskTargetArg, channel: number): Promise<DeskResult<DeskRead> | null> =>
      ipcRenderer.invoke(Channels.deskRead, {
        target,
        channel,
      }) as Promise<DeskResult<DeskRead> | null>,
    write: (
      target: DeskTargetArg,
      channel: number,
      processing: Processing,
    ): Promise<DeskResult<DeskWritten> | null> =>
      ipcRenderer.invoke(Channels.deskWrite, {
        target,
        channel,
        processing,
      }) as Promise<DeskResult<DeskWritten> | null>,
    channels: (
      t: DeskTargetArg,
    ): Promise<DeskResult<{ channel: number; name: string | null }[]> | null> =>
      ipcRenderer.invoke(Channels.deskChannels, t) as Promise<DeskResult<
        { channel: number; name: string | null }[]
      > | null>,
    importProfile: (): Promise<{ profile: DeskProfile | null; file: string | null } | null> =>
      ipcRenderer.invoke(Channels.deskImportProfile) as Promise<{
        profile: DeskProfile | null;
        file: string | null;
      } | null>,
  },
  /** Processing presets as files: save some, or read a presets file or a text EQ. */
  presets: {
    export: (presets: ProcessingPreset[], name: string): Promise<boolean | null> =>
      ipcRenderer.invoke(Channels.presetsExport, { presets, name }) as Promise<boolean | null>,
    import: (): Promise<PresetImport | null> =>
      ipcRenderer.invoke(Channels.presetsImport) as Promise<PresetImport | null>,
  },
  /** Viewers and likes while live on a signed-in platform. */
  liveStats: {
    on: (cb: (s: LiveStats) => void): (() => void) => listen(Channels.liveStats, cb),
  },
  /** What Onda did about the YouTube event on going live (found one, made one, or couldn't). */
  youtubeEvent: {
    on: (cb: (r: YouTubeEventResult) => void): (() => void) => listen(Channels.youtubeEvent, cb),
  },
} as const;

export type OndaApi = typeof api;

contextBridge.exposeInMainWorld('onda', api);
