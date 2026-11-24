import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import { cpus } from 'node:os';
import { z } from 'zod';
import { cleanStreamKey, isStreamKey } from '../engine/addresses';
import { findFfmpeg, probeAacEncoder, probeEncoders } from '../engine/ffmpeg';
import { sampleProcess } from '../engine/health';
import type { Logger } from '../engine/logger';
import { STREAM_ENCODERS, type StreamEncoderId } from '../engine/types';
import type { Accounts } from './accounts/accounts';
import type { ChatHub } from './chat/chatHub';
import type { LiveInfoService } from './liveInfo/liveInfo';
import type { KeyChannels } from './youtube/keyChannels';
import type { Session } from './session';
import { noteActivity } from './stallWatch';
import { SessionRequestSchema, SessionStopSchema } from './sessionPlan';
import {
  ACCOUNT_PLATFORMS,
  CHAT_MAX_LENGTH,
  Channels,
  type AppMetrics,
  type EncoderSupport,
  type KeyChannel,
} from './ipcContract';
import type { MediaLibrary } from './media/mediaLibrary';
import { MAX_IMPORT } from './media/mediaLibrary';
import { MEDIA_EXTENSIONS } from './mediaTypes';
import type { SecretStore } from './secretStore';

const DestinationId = z.string().min(1).max(64);
const SaveKey = z.object({ id: DestinationId, key: z.string().min(1).max(2000) });
const Ids = z.array(DestinationId).max(16);
const Platform = z.enum(ACCOUNT_PLATFORMS);
const ChannelId = z.string().min(1).max(128);

/** Stream keys are saved under this name in the secret store. */
export const streamKeyName = (destinationId: string): string => `stream-key:${destinationId}`;

const isEncoder = (n: string): n is StreamEncoderId =>
  (STREAM_ENCODERS as readonly string[]).includes(n);

/** Encoders that really work here: ffmpeg encodes a few test frames with each (once per run). */
async function detectEncoders(): Promise<EncoderSupport> {
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) return { ffmpeg: false, video: [], appleAac: false };
  const [video, aac] = await Promise.all([probeEncoders(ffmpeg), probeAacEncoder(ffmpeg)]);
  return { ffmpeg: true, video: video.filter(isEncoder), appleAac: aac === 'aac_at' };
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Onda's processes (main, pages, GPU) and the encoder (ffmpeg, a separate program Electron
 * doesn't count) added up; CPU as a share of every core.
 */
async function appMetrics(encoderPid: number | null): Promise<AppMetrics> {
  const all = app.getAppMetrics();
  const cores = Math.max(1, cpus().length);
  const cpu = all.reduce((sum, p) => sum + p.cpu.percentCPUUsage, 0) / cores;
  const mb = all.reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024;
  const ff = encoderPid ? await sampleProcess(encoderPid) : null;
  const encoder = ff ? { cpu: round1(ff.cpu / cores), memoryMB: ff.memMB } : null;
  return {
    cpu: round1(cpu + (encoder?.cpu ?? 0)),
    memoryMB: Math.round(mb + (encoder?.memoryMB ?? 0)),
    encoder,
  };
}

interface IpcDeps {
  /** Only Onda's own page may call main (security/trust.ts). */
  isOurPage: (url: string | undefined) => boolean;
  secrets: SecretStore;
  media: MediaLibrary;
  accounts: Accounts;
  chat: ChatHub;
  keyChannels: KeyChannels;
  session: Session;
  liveInfo: LiveInfoService;
  log: Logger;
}

/** Where each system lets an app record the computer's sound (desktop audio). */
const SOUND_PRIVACY: Partial<Record<NodeJS.Platform, string>> = {
  darwin: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
};

/**
 * Every IPC handler. Each checks the sender is Onda's page and parses its arguments with Zod;
 * a refused or malformed call gets null. Stream keys go in and are never sent back out.
 */
export function registerIpc({
  isOurPage,
  secrets,
  media,
  accounts,
  chat,
  keyChannels,
  session,
  liveInfo,
  log,
}: IpcDeps): void {
  const handle = <S extends z.ZodType, R>(
    channel: string,
    schema: S,
    fn: (args: z.infer<S>) => Promise<R>,
  ): void => {
    ipcMain.handle(channel, async (e: IpcMainInvokeEvent, raw: unknown) => {
      noteActivity(channel);
      if (!isOurPage(e.senderFrame?.url)) return null;
      const args = schema.safeParse(raw);
      if (!args.success) return null;
      return fn(args.data);
    });
  };

  handle(Channels.detectEncoders, z.undefined(), detectEncoders);
  handle(Channels.appMetrics, z.undefined(), () => appMetrics(session.encoderPid));
  handle(Channels.openSoundPrivacy, z.undefined(), async () => {
    const url = SOUND_PRIVACY[process.platform];
    if (url) await shell.openExternal(url);
    return Boolean(url);
  });

  handle(Channels.saveStreamKey, SaveKey, async ({ id, key }) => {
    const clean = cleanStreamKey(key);
    if (!isStreamKey(clean)) return false;
    try {
      await secrets.set(streamKeyName(id), clean);
      return true;
    } catch (err) {
      // Never the key: only that saving failed (secure storage unavailable, disk).
      log.warn('stream key not saved', { reason: err instanceof Error ? err.message : 'unknown' });
      return false;
    }
  });

  handle(Channels.savedStreamKeys, Ids, async (ids) => {
    const names = await secrets.names();
    return Object.fromEntries(ids.map((id) => [id, names.has(streamKeyName(id))]));
  });

  // Whose channel each key opens; a connected channel's keys by name, and using one. Keys are
  // compared and saved here: the page sees channel names and key titles only.
  handle(Channels.streamKeyChannels, Ids, async (ids) => {
    const out: Record<string, KeyChannel> = {};
    for (const id of ids)
      out[id] = await keyChannels.ofDestination(id).catch(() => ({ state: 'unknown' as const }));
    return out;
  });
  handle(Channels.channelStreamKeys, ChannelId, (channelId) => keyChannels.streamKeys(channelId));
  handle(
    Channels.useChannelStreamKey,
    z.object({ id: DestinationId, channelId: ChannelId, streamId: z.string().min(1).max(128) }),
    ({ id, channelId, streamId }) =>
      keyChannels.useStreamKey(id, channelId, streamId).catch((err: unknown) => {
        log.warn('channel key not used', {
          reason: err instanceof Error ? err.message : 'unknown',
        });
        return false;
      }),
  );

  handle(Channels.mediaList, z.undefined(), () => media.list());
  handle(Channels.mediaPick, z.undefined(), async () => {
    const win = BrowserWindow.getFocusedWindow();
    const options: Electron.OpenDialogOptions = {
      title: 'Add media',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Video, audio and pictures', extensions: MEDIA_EXTENSIONS.map((e) => e.slice(1)) },
      ],
    };
    const picked = await (win
      ? dialog.showOpenDialog(win, options)
      : dialog.showOpenDialog(options));
    return picked.canceled ? [] : media.add(picked.filePaths);
  });
  // Dropped files arrive as paths (the preload reads them from the File objects); the library
  // takes only media files that exist.
  handle(Channels.mediaAdd, z.array(z.string().min(1).max(4096)).max(MAX_IMPORT), (paths) =>
    media.add(paths),
  );
  handle(Channels.mediaRemove, DestinationId, async (id) => {
    await media.remove(id);
    return true;
  });

  // Accounts: tokens stay in main; the page gets a channel's name or why sign-in stopped.
  handle(Channels.accountConnect, Platform, (p) => accounts.connect(p));
  handle(Channels.accountCancel, z.undefined(), () => {
    accounts.cancel();
    return Promise.resolve(true);
  });
  handle(Channels.accountStatus, z.undefined(), () => accounts.status());
  handle(
    Channels.accountDisconnect,
    z.object({ platform: Platform, id: ChannelId }),
    async ({ platform, id }) => {
      await accounts.disconnect(platform, id);
      return true;
    },
  );

  handle(Channels.chatWatch, z.object({ on: z.boolean(), destinations: Ids }), async (w) => {
    await chat.watch(w.on, w.destinations);
    return true;
  });
  handle(Channels.chatSend, z.string().trim().min(1).max(CHAT_MAX_LENGTH), (text) =>
    chat.send(text),
  );

  // Going live and recording: the studio asks, main runs ffmpeg (keys never leave main).
  handle(Channels.sessionStart, SessionRequestSchema, (req) => {
    session.start(req);
    return Promise.resolve(session.current);
  });
  handle(Channels.sessionStop, SessionStopSchema, (what) => {
    session.stop(what);
    return Promise.resolve(true);
  });
  handle(Channels.sessionLighten, z.undefined(), () => Promise.resolve(session.lighten('user')));
  handle(Channels.sessionRestore, z.undefined(), () => Promise.resolve(session.restore('user')));
  handle(Channels.sessionAutoLighten, z.boolean(), (on) => {
    session.setAutoLighten(on);
    return Promise.resolve(true);
  });

  // The stream's title, description and thumbnail onto every connected channel (tokens stay here).
  handle(
    Channels.liveInfoApply,
    z.object({
      info: z.object({
        title: z.string().max(500),
        description: z.string().max(5000),
        thumbnailId: z.string().max(64).nullable(),
      }),
      destinations: Ids,
      waitForBroadcast: z.boolean(),
    }),
    ({ info, destinations, waitForBroadcast }) =>
      liveInfo.apply(info, { destinations, waitForBroadcast }),
  );

  handle(Channels.forgetStreamKey, DestinationId, async (id) => {
    await secrets.delete(streamKeyName(id));
    return true;
  });
}
