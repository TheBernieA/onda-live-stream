import type { StreamEncoderId } from '../engine/types';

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
} as const;

/** Platforms Onda can sign in to so far. */
export const ACCOUNT_PLATFORMS = ['youtube'] as const;
export type AccountPlatform = (typeof ACCOUNT_PLATFORMS)[number];

/** What the page learns about a connected account: its name, never a token. */
export interface ConnectedAccount {
  name: string;
}
export type AccountStatus = Record<AccountPlatform, ConnectedAccount | null>;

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
  | 'timeout'
  | 'failed';
export type ConnectResult =
  | { ok: true; account: ConnectedAccount }
  | { ok: false; reason: ConnectFailure };

export interface AppMetrics {
  /** Share of the whole computer's CPU used by Onda's processes, 0–100. */
  cpu: number;
  /** Memory in use by Onda's processes, in MB. */
  memoryMB: number;
}

export interface EncoderSupport {
  /** An ffmpeg was found (none: streaming can't start, see docs/engine.md). */
  ffmpeg: boolean;
  /** H.264 encoders that encoded test frames on this computer (in ffmpeg's order). */
  video: StreamEncoderId[];
  /** Apple's AAC encoder is available (macOS builds of ffmpeg). */
  appleAac: boolean;
}
