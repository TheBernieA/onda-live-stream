import { thumbnailFrom } from './liveInfo/thumbnail';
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
import type { AutoBroadcast } from './youtube/autoBroadcast';
import type { FacebookAccounts } from './facebook/accounts';
import type { FacebookLive } from './facebook/liveVideos';
import type { Session } from './session';
import { noteActivity } from './stallWatch';
import { SessionRequestSchema, SessionStopSchema } from './sessionPlan';
import {
  ACCOUNT_PLATFORMS,
  CHAT_MAX_LENGTH,
  Channels,
  DEFAULT_BROADCAST,
  type AppMetrics,
  type EncoderSupport,
  type KeyChannel,
} from './ipcContract';
import type { MediaLibrary } from './media/mediaLibrary';
import { MAX_IMPORT } from './media/mediaLibrary';
import { MEDIA_EXTENSIONS } from './mediaTypes';
import type { SecretStore } from './secretStore';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { readDeskProfileFile } from '../engine/audio/desk';
import { DeskProfileSchema } from '../engine/audio/deskSchema';
import { parseEqText } from '../engine/audio/eqText';
import { presetFileText, readPresetFile } from '../engine/audio/processing';
import { ProcessingPresetSchema, ProcessingSchema } from '../engine/audio/processingSchema';
import { DeskError, type DeskLink } from './desk/deskLink';
import type { DeskResult, PresetImport } from './ipcContract';

const DestinationId = z.string().min(1).max(64);
const SaveKey = z.object({ id: DestinationId, key: z.string().min(1).max(2000) });
const Ids = z.array(DestinationId).max(16);
const Platform = z.enum(ACCOUNT_PLATFORMS);
const ChannelId = z.string().min(1).max(128);
/** Where a sound desk is (a host name or address only) and how to speak to it. */
const DeskTarget = z.object({
  profile: DeskProfileSchema,
  host: z
    .string()
    .trim()
    .min(1)
    .max(253)
    .regex(/^[A-Za-z0-9.:\-[\]]+$/),
  port: z.number().int().min(0).max(65_535),
});
const DeskChannel = z.number().int().min(1).max(128);
/** The largest presets file, text EQ or desk profile read (1 MB). */
const MAX_SMALL_TEXT = 1024 * 1024;

/** A small text file the creator picked (presets, an EQ, a desk profile); null if it's too big. */
async function readSmallText(file: string): Promise<string | null> {
  return (await stat(file)).size > MAX_SMALL_TEXT ? null : readFile(file, 'utf8');
}

/** A desk request's answer, or the reason it failed in words (never a stack). */
async function deskResult<T>(job: () => Promise<T>): Promise<DeskResult<T>> {
  try {
    return { ok: true, value: await job() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof DeskError ? err.message : 'The sound desk didn’t do that.',
    };
  }
}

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
  autoBroadcast: AutoBroadcast;
  facebook: FacebookAccounts;
  facebookLive: FacebookLive;
  session: Session;
  liveInfo: LiveInfoService;
  desk: DeskLink;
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
  autoBroadcast,
  facebook,
  facebookLive,
  session,
  liveInfo,
  desk,
  log,
}: IpcDeps): void {
  const handle = <S extends z.ZodType, R>(
    channel: string,
    schema: S,
    /** `e`: who asked (pickers open over the window the click came from). */
    fn: (args: z.infer<S>, e: IpcMainInvokeEvent) => Promise<R>,
  ): void => {
    ipcMain.handle(channel, async (e: IpcMainInvokeEvent, raw: unknown) => {
      noteActivity(channel);
      if (!isOurPage(e.senderFrame?.url)) return null;
      const args = schema.safeParse(raw);
      if (!args.success) return null;
      // A handler that throws gives the page null (like a refusal) and the log the reason,
      // never Node's raw error (it can carry file paths).
      try {
        return await fn(args.data, e);
      } catch (err) {
        log.warn('ipc handler failed', { channel, reason: String(err) });
        return null;
      }
    });
  };

  /**
   * The window a request came from: pickers open as its sheet, on top of it. The focused window
   * isn't reliable (none may count as focused, and the picker then opens loose, often behind).
   */
  const windowOf = (e: IpcMainInvokeEvent): BrowserWindow | null =>
    BrowserWindow.fromWebContents(e.sender) ?? BrowserWindow.getFocusedWindow();

  /** One file the creator picks (its path stays in main). */
  const pickFile = async (
    e: IpcMainInvokeEvent,
    title: string,
    filters: Electron.FileFilter[],
  ): Promise<string | null> => {
    const win = windowOf(e);
    const options: Electron.OpenDialogOptions = { title, properties: ['openFile'], filters };
    const res = await (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options));
    return res.canceled ? null : (res.filePaths[0] ?? null);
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

  // Sound desk: the page sends the desk's profile and address with each request.
  handle(Channels.deskStatus, DeskTarget, (t) => deskResult(() => desk.status(t)));
  handle(Channels.deskRead, z.object({ target: DeskTarget, channel: DeskChannel }), (a) =>
    deskResult(() => desk.read(a.target, a.channel)),
  );
  handle(
    Channels.deskWrite,
    z.object({ target: DeskTarget, channel: DeskChannel, processing: ProcessingSchema }),
    (a) => deskResult(() => desk.write(a.target, a.channel, a.processing)),
  );
  handle(Channels.deskChannels, DeskTarget, (t) => deskResult(() => desk.channels(t)));
  handle(Channels.deskImportProfile, z.undefined(), async (_args, e) => {
    const file = await pickFile(e, 'Import a sound desk profile', [
      { name: 'Desk profile', extensions: ['json'] },
    ]);
    if (!file) return { profile: null, file: null };
    const text = await readSmallText(file);
    return { profile: text === null ? null : readDeskProfileFile(text), file: basename(file) };
  });

  // Processing presets: files the creator picks. Only their text crosses (never a path).
  handle(
    Channels.presetsExport,
    z.object({
      presets: z.array(ProcessingPresetSchema).min(1).max(500),
      name: z.string().max(80),
    }),
    async ({ presets, name }, e) => {
      const win = windowOf(e);
      const safe = name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Onda presets';
      const options: Electron.SaveDialogOptions = {
        title: 'Export presets',
        defaultPath: `${safe}.onda-presets.json`,
        filters: [{ name: 'Presets', extensions: ['json'] }],
      };
      const res = await (win
        ? dialog.showSaveDialog(win, options)
        : dialog.showSaveDialog(options));
      if (res.canceled || !res.filePath) return false;
      await writeFile(res.filePath, presetFileText(presets), 'utf8');
      return true;
    },
  );
  handle(Channels.presetsImport, z.undefined(), async (_args, e): Promise<PresetImport> => {
    const file = await pickFile(e, 'Import presets or an EQ', [
      { name: 'Presets or EQ (Onda, Lampstand, Equalizer APO, REW)', extensions: ['json', 'txt'] },
      { name: 'All files', extensions: ['*'] },
    ]);
    if (!file) return { kind: 'none' };
    const name = basename(file);
    const text = await readSmallText(file);
    if (text === null) return { kind: 'unreadable', file: name };
    const presets = readPresetFile(text);
    if (presets) return { kind: 'presets', file: name, presets };
    const eq = parseEqText(text);
    return eq ? { kind: 'eqText', file: name, eq } : { kind: 'unreadable', file: name };
  });

  handle(Channels.mediaList, z.undefined(), () => media.list());
  handle(Channels.mediaPick, z.undefined(), async (_args, e) => {
    const win = windowOf(e);
    const options: Electron.OpenDialogOptions = {
      title: 'Add media',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Video, audio and pictures', extensions: MEDIA_EXTENSIONS.map((e) => e.slice(1)) },
      ],
    };
    // Whether the picker opened, and on which window, says where a "nothing happens" is.
    log.info('media picker opened', { onWindow: Boolean(win), visible: win?.isVisible() ?? false });
    const picked = await (win
      ? dialog.showOpenDialog(win, options)
      : dialog.showOpenDialog(options));
    log.info('media picker closed', { cancelled: picked.canceled, files: picked.filePaths.length });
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
  // The Facebook Pages a destination can go live on (ids and names; tokens stay here).
  handle(Channels.facebookPages, z.undefined(), () => facebook.pages().catch(() => []));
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
  handle(Channels.sessionStart, SessionRequestSchema, async (req) => {
    const wasStreaming = session.current.streaming;
    // Facebook Pages first: each gets its live video, whose address is where ffmpeg sends it.
    if (req.stream) {
      const targets = req.destinations.flatMap((d) =>
        d.enabled && d.platform === 'facebook' && d.page
          ? [{ destinationId: d.id, pageId: d.page.id, pageName: d.page.name }]
          : [],
      );
      if (targets.length)
        await facebookLive.prepare(targets, {
          title: req.broadcast?.title ?? '',
          description: req.broadcast?.description ?? '',
        });
    }
    // Where recordings go is main's to decide (the page never chooses a path): Movies/Videos.
    session.start({
      ...req,
      settings: { ...req.settings, recording: { ...req.settings.recording, folder: null } },
    });
    // Going live (not a change while live): each YouTube key gets an event if it has none.
    if (req.stream && !wasStreaming && req.broadcast)
      void autoBroadcast.prepare(
        session.streamingTo('youtube'),
        req.broadcast,
        (id) => req.broadcast?.events[id] ?? DEFAULT_BROADCAST,
      );
    return session.current;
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
      /** Facebook destinations going live on a Page (each with its Page). */
      facebook: z
        .array(z.object({ id: DestinationId, pageId: z.string().min(1).max(64) }))
        .max(8)
        .default([]),
      waitForBroadcast: z.boolean(),
    }),
    async ({ info, destinations, facebook: pages, waitForBroadcast }) => [
      ...(destinations.length
        ? await liveInfo.apply(info, { destinations, waitForBroadcast })
        : []),
      ...(pages.length
        ? await facebookLive.update(
            pages.map((p) => ({ destinationId: p.id, pageId: p.pageId })),
            info,
            async (id) => {
              const found = await media.resolve(id);
              return found ? thumbnailFrom(found.path) : null;
            },
            // Not live yet: an unpublished draft, to check it on Facebook before going live.
            { draft: !session.current.streaming },
          )
        : []),
    ],
  );

  handle(Channels.forgetStreamKey, DestinationId, async (id) => {
    await secrets.delete(streamKeyName(id));
    return true;
  });
}
