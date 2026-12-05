import type { StreamEncoderId } from '../engine/types';
import type { EqTextResult } from '../engine/audio/eqText';
import type { FitNote } from '../engine/audio/processing';
import type { DeskProfile } from '../engine/audio/deskSchema';
import type { Processing, ProcessingPreset } from '../engine/audio/processingSchema';

/**
 * Onda's IPC: channel names and what crosses them. Shared by main and the preload (names and
 * types only, so the sandboxed preload stays tiny).
 */
export const Channels = {
  /** Which encoders work on this computer (asked by Settings › Output). */
  detectEncoders: 'onda:detect-encoders',
  /** Save a destination's stream key in the OS keychain. Keys only ever go this way. */
  saveStreamKey: 'onda:stream-key:save',
  /** Which destinations have a key saved (never the keys). */
  savedStreamKeys: 'onda:stream-key:saved',
  forgetStreamKey: 'onda:stream-key:forget',
  /** Which channel each destination's key belongs to (KeyChannel; never the keys). */
  streamKeyChannels: 'onda:stream-key:channels',
  /** A connected channel's stream keys, by name; and saving one of them for a destination. */
  channelStreamKeys: 'onda:stream-key:of-channel',
  useChannelStreamKey: 'onda:stream-key:use-channel',
  /** Open the system's privacy settings where desktop audio is allowed (a fixed page only). */
  openSoundPrivacy: 'onda:system:sound-privacy',
  /** Onda's own CPU and memory use, for the status bar. */
  appMetrics: 'onda:app-metrics',
  /** The media library: list, pick files (native dialog), add dropped files, remove. */
  mediaList: 'onda:media:list',
  mediaPick: 'onda:media:pick',
  mediaAdd: 'onda:media:add',
  mediaRemove: 'onda:media:remove',
  /** Platform accounts: sign in (in the browser), stop waiting, who is connected, disconnect. */
  accountConnect: 'onda:account:connect',
  accountCancel: 'onda:account:cancel',
  accountStatus: 'onda:account:status',
  accountDisconnect: 'onda:account:disconnect',
  /** Chat: start or stop following (while the Chat panel shows), send a message, events out. */
  chatWatch: 'onda:chat:watch',
  chatSend: 'onda:chat:send',
  /** main → page: ChatEvent. */
  chatEvent: 'onda:chat:event',
  /** main → page: an account was connected, disconnected or dropped by its platform. */
  accountsChanged: 'onda:account:changed',
  /** main → page: the code to type while a sign-in waits for it (Facebook), or null. */
  accountCode: 'onda:account:code',
  /** The Facebook Pages the signed-in people can go live on (ids and names). */
  facebookPages: 'onda:facebook:pages',
  /** main → page: FacebookLiveResult (Onda made a Page's live video on going live). */
  facebookLive: 'onda:facebook-live',
  /** main → page: LiveStats (viewers, likes) while live on a signed-in platform. */
  liveStats: 'onda:live-stats',
  /** main → page: YouTubeEventResult (Onda found or made the YouTube event on going live). */
  youtubeEvent: 'onda:youtube-event',
  /** studio → main → stream window: a part of what Live shows and plays (ProgramPart). */
  programPush: 'onda:program:push',
  programPart: 'onda:program:part',
  /** stream window → main: its page is ready for parts; a batch of the stream's sound. */
  programReady: 'onda:program:ready',
  programPcm: 'onda:program:pcm',
  /**
   * GPU pipeline. main → stream window: encode (EncodeConfig), change the bitrate, ask for a
   * keyframe, or stop (null); can this computer encode this size in hardware (EncodeConfig).
   * stream window → main: an encoded frame (data, key, µs, avcC?); the encoder's reports.
   */
  programEncode: 'onda:program:encode',
  programProbe: 'onda:program:probe',
  programVideo: 'onda:program:video',
  programEncoder: 'onda:program:encoder',
  /** studio → main: go live / record, stop; main → studio: the session's status. */
  sessionStart: 'onda:session:start',
  sessionStop: 'onda:session:stop',
  /** studio → main: this computer can't keep up; restart the stream one mode lighter. */
  sessionLighten: 'onda:session:lighten',
  /** studio → main: it's been keeping up; go back up one mode, towards the settings. */
  sessionRestore: 'onda:session:restore',
  /** studio → main: "Lighten by itself" switched (applies to the running session too). */
  sessionAutoLighten: 'onda:session:auto-lighten',
  sessionStatus: 'onda:session:status',
  /** studio → main: put the stream's title, description and thumbnail on every channel. */
  liveInfoApply: 'onda:live-info:apply',
  /** Sound desk (OSC): is it answering, read or set a channel's processing, its channel names. */
  deskStatus: 'onda:desk:status',
  deskRead: 'onda:desk:read',
  deskWrite: 'onda:desk:write',
  deskChannels: 'onda:desk:channels',
  /** Pick a desk profile file (checked, returned; the page keeps it). */
  deskImportProfile: 'onda:desk:import-profile',
  /** Processing presets to a file the creator picks, and a presets file or text EQ back. */
  presetsExport: 'onda:presets:export',
  presetsImport: 'onda:presets:import',
} as const;

/** A sound desk request's answer, or what went wrong (said to the creator). */
export type DeskResult<T> = { ok: true; value: T } | { ok: false; error: string };
/** Where a desk is and how to speak to it (the page sends it with each request). */
export interface DeskTargetArg {
  profile: DeskProfile;
  host: string;
  port: number;
}
export type DeskRead = { name: string | null; processing: Processing };
export type DeskWritten = { notes: FitNote[]; previous: Processing | null };

/** What a picked file held: Onda (or Lampstand) presets, or a text EQ to turn into one. */
export type PresetImport =
  | { kind: 'none' }
  | { kind: 'presets'; file: string; presets: ProcessingPreset[] }
  | { kind: 'eqText'; file: string; eq: EqTextResult }
  | { kind: 'unreadable'; file: string };

/** Platforms Onda can sign in to so far. */
export const ACCOUNT_PLATFORMS = ['youtube', 'facebook'] as const;
export type AccountPlatform = (typeof ACCOUNT_PLATFORMS)[number];

/** The code to type while a sign-in waits for it (Facebook's Login for Devices). */
export interface AccountCode {
  platform: AccountPlatform;
  userCode: string;
  /** Where to type it (Onda opens it in the browser). */
  verificationUri: string;
  /** When the code runs out (ms since 1970). */
  expiresAt: number;
}

/** A Facebook Page a signed-in person can go live on (never its token). */
export interface FacebookPage {
  id: string;
  name: string;
  /** Who signed in with it. */
  personId: string;
}

/** What the page learns about a connected channel: its id and name, never a token. */
export interface ConnectedAccount {
  id: string;
  name: string;
}
/** Every connected channel, per platform (one Google account can hold several channels). */
export type AccountStatus = Record<AccountPlatform, ConnectedAccount[]>;

/**
 * Whose channel a destination's stream key opens, as found by main (the key never leaves it).
 * 'other': a key no connected channel has; 'notConnected': no channel connected to check
 * against; 'unknown': couldn't check (offline, API allowance used up).
 */
export type KeyChannel =
  | {
      state: 'channel';
      platform: AccountPlatform;
      id: string;
      name: string;
      /** Which of the channel's stream keys it is (its id there, never the key). */
      streamId?: string;
    }
  | { state: 'other' | 'notConnected' | 'noKey' | 'unknown' };

/** One of a connected channel's stream keys, by its name on the platform (never the key). */
export interface ChannelStreamKey {
  id: string;
  title: string;
  /** When YouTube made it (ms). */
  created?: number;
}

/**
 * A channel's stream keys; 'liveOff': the platform hasn't enabled live streaming on the channel
 * yet (YouTube: verify it and turn on live, up to 24 hours the first time); null: not readable.
 */
export type ChannelStreamKeys = ChannelStreamKey[] | 'liveOff' | null;

export type ConnectFailure =
  /** Onda was built without the platform's app credentials. */
  | 'notConfigured'
  /** Another sign-in started, or the person pressed Cancel. */
  | 'cancelled'
  /** The person said no on the platform's page. */
  | 'denied'
  /** Some permissions were unticked on the consent page. */
  | 'scopes'
  /** The Google account has no YouTube channel. */
  | 'noChannel'
  /** The Facebook account manages no Page Onda can go live on. */
  | 'noPages'
  /** Facebook didn't accept the build's app ID or client token. */
  | 'appKeys'
  /** "Login from Devices" is off in the Meta app. */
  | 'deviceLoginOff'
  /** Facebook won't give the Page permissions through code sign-in. */
  | 'devicePermissions'
  | 'timeout'
  | 'failed'
  /** Signed in, but YouTube refused to show the account's channel (403: the account's restrictions). */
  | 'channelRefused';
export type ConnectResult =
  { ok: true; account: ConnectedAccount } | { ok: false; reason: ConnectFailure };

export interface AppMetrics {
  /** Share of the whole computer's CPU used by Onda's processes (encoder included), 0–100. */
  cpu: number;
  /** Memory in use by Onda's processes (encoder included), in MB. */
  memoryMB: number;
  /** The encoder's (ffmpeg's) part of those, while it runs. */
  encoder: { cpu: number; memoryMB: number } | null;
}

export interface EncoderSupport {
  /** An ffmpeg was found (none: streaming can't start, see docs/engine.md). */
  ffmpeg: boolean;
  /** H.264 encoders that encoded test frames on this computer (in ffmpeg's order). */
  video: StreamEncoderId[];
  /** Apple's AAC encoder is available (macOS builds of ffmpeg). */
  appleAac: boolean;
}

/** Longest chat message Onda sends (YouTube's limit; the shortest of the platforms). */
export const CHAT_MAX_LENGTH = 200;

export interface ChatMessage {
  /** Unique per platform. */
  id: string;
  platform: AccountPlatform;
  author: string;
  /** The author's standing in this chat. */
  role: 'owner' | 'moderator' | 'member' | 'viewer';
  verified: boolean;
  text: string;
  /** ms since the epoch. */
  at: number;
  /** Paid messages (Super Chat, Super Sticker) carry their amount as shown, e.g. "€5.00". */
  amount?: string;
  /** A notice rather than a message (a new member, a milestone). */
  notice?: boolean;
}

export type ChatStatus =
  /** Looking for the live broadcast's chat. */
  | 'connecting'
  /** Signed in, but nothing is live on this account right now. */
  | 'offline'
  | 'live'
  /** The platform's API allowance for today is used up. */
  | 'quota'
  /** The platform refused: a permission wasn't given at sign-in (connect again and allow it). */
  | 'noPermission'
  | 'error';

export type ChatEvent =
  | { type: 'messages'; messages: ChatMessage[] }
  | { type: 'removed'; platform: AccountPlatform; ids: string[] }
  | { type: 'status'; platform: AccountPlatform; status: ChatStatus | null };

export type ChatSendResult = Partial<Record<AccountPlatform, boolean>>;

/** The stream's information, set once in Onda for every channel. */
export interface LiveInfo {
  title: string;
  description: string;
  /** A picture from the media library, or none. */
  thumbnailId: string | null;
}

/** Who can watch a YouTube event Onda makes. */
export const BROADCAST_PRIVACY = ['public', 'unlisted', 'private'] as const;
export type BroadcastPrivacy = (typeof BROADCAST_PRIVACY)[number];

/**
 * How far behind live YouTube viewers are: normal (15–30 s, the smoothest for viewers on weak
 * connections), low (about 5–10 s), ultra low (2–5 s, chat feels live; more buffering for some).
 */
export const BROADCAST_LATENCY = ['normal', 'low', 'ultraLow'] as const;
export type BroadcastLatency = (typeof BROADCAST_LATENCY)[number];

/** A YouTube channel's own choices for the events Onda makes on it (set in its destination). */
export interface BroadcastSettings {
  privacy: BroadcastPrivacy;
  latency: BroadcastLatency;
}
export const DEFAULT_BROADCAST: BroadcastSettings = { privacy: 'public', latency: 'low' };

/** What a YouTube event Onda makes is set up with (going live). */
export interface BroadcastInfo extends BroadcastSettings {
  title: string;
  description: string;
}

/** What Onda did about a YouTube key's event on going live. */
/** Why YouTube won't notify subscribers that an event went live. */
export type SilentReason = 'madeForKids' | 'unlisted' | 'private';

export type YouTubeEventResult =
  | { state: 'existing'; channel: string; silent?: SilentReason }
  | {
      state: 'created';
      channel: string;
      privacy: BroadcastPrivacy;
      videoId: string;
      silent?: SilentReason;
    }
  | { state: 'failed'; channel: string; reason: string };

/** What Onda did about a Facebook Page's live video on going live. */
export type FacebookLiveResult =
  | { state: 'created'; page: string; videoId: string }
  | { state: 'failed'; page: string; reason: string };

/** What happened on one account when the information was applied. */
export interface LiveInfoResult {
  platform: AccountPlatform;
  /** The channel it was applied to (absent: none connected for that destination). */
  channelId?: string;
  state: 'applied' | 'partly' | 'noBroadcast' | 'notConnected' | 'failed';
  /** Which parts went through. */
  applied: ('title' | 'description' | 'thumbnail')[];
  /** Why something didn't (in words for the creator). */
  reason?: string;
  /** Facebook, before going live: it went on an unpublished draft (and where to see it). */
  draft?: { link: string | null };
}

/**
 * A platform's live readings. 'off': not streaming there; 'noBroadcast': nothing on air on the
 * key's channel; 'otherChannel': the stream key belongs to a channel Onda isn't connected to (so
 * chat, viewers and stream info can't see the stream).
 */
export interface LiveStats {
  platform: AccountPlatform;
  state: 'off' | 'live' | 'noBroadcast' | 'otherChannel' | 'notConnected' | 'quota' | 'error';
  viewers: number | null;
  likes: number | null;
  /**
   * Each channel's own readings (YouTube: by channel id; Facebook: by Page id), so every
   * destination shows its channel's viewers and likes, not the platform's total.
   */
  byChannel?: Record<string, { viewers: number | null; likes: number | null }>;
  /**
   * What YouTube's own ingest sees of the stream key (absent when the key's stream isn't known):
   * Onda's "on air" only means it is sending; this says whether viewers can watch.
   */
  ingest?: IngestView;
}

/** What YouTube itself sees of a stream key while Onda sends to it (youtube/broadcasts.ts). */
export interface IngestView {
  /** The key's stream: 'active' (receiving), 'inactive' (nothing arriving), 'ready', 'error'. */
  stream: string | null;
  /** YouTube's stream health: 'good', 'ok', 'bad', 'noData'. */
  health: string | null;
  /** YouTube's own complaints (error and warning severity), e.g. "bitrateLow". */
  issues: string[];
  /** The broadcast the key feeds: 'ready', 'testing', 'live'…; null: none bound to it. */
  broadcast: string | null;
  privacy: string | null;
  /** That broadcast starts by itself when data arrives (false: Go live in YouTube Studio). */
  autoStart: boolean | null;
  /**
   * The channel's other open broadcasts (not complete), bound to a different stream key or to
   * none: "live" here while this key has none means YouTube Studio streams from another key.
   */
  others: string[];
}
