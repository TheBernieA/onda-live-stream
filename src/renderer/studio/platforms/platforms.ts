/**
 * The places a creator streams to, and what each one allows for a live title. Limits are only
 * listed where the platform documents one; the rest are checked when platform sign-in lands.
 */

/** Up to this many destinations stream at once (StreamSettingsSchema). */
export const MAX_DESTINATIONS = 8;

export const PLATFORM_IDS = ['youtube', 'twitch', 'facebook', 'kick', 'custom', 'srt'] as const;
export type PlatformId = (typeof PLATFORM_IDS)[number];

export interface PlatformInfo {
  name: string;
  /** Brand colour for the mark and status chips. */
  color: string;
  /** Longest live title the platform accepts, in characters. */
  titleLimit?: number;
  /** The title can be set from Onda once the platform is signed in (custom servers have none). */
  hasTitle: boolean;
  /**
   * What of the stream info Onda can put on this platform through its account (title is
   * hasTitle), and the account that does it ('youtube' works now; the rest arrive with their
   * sign-ins).
   */
  info: {
    description: boolean;
    thumbnail: boolean;
    signIn: 'youtube' | 'twitch' | 'facebook' | 'kick' | null;
  };
  /** Longest description the platform takes. */
  descriptionLimit?: number;
  /** One line for the "add destination" list. */
  blurb: string;
  /**
   * The server address: 'fixed' (Onda knows the platform's secure ingest), 'prefilled' (a
   * usual one, editable), 'required' (each account has its own: paste it), or 'address' (a
   * direct link's srt:// or udp:// receiver; no key).
   */
  server: 'fixed' | 'prefilled' | 'required' | 'address';
  defaultServer?: string;
  /** Where the stream key (and server) are found, for the "Find your key" link. */
  keyPage?: { label: string; url: string };
}

export const PLATFORMS: Record<PlatformId, PlatformInfo> = {
  youtube: {
    info: { description: true, thumbnail: true, signIn: 'youtube' },
    descriptionLimit: 5000,
    name: 'YouTube',
    color: '#ff0033',
    titleLimit: 100,
    hasTitle: true,
    blurb: 'YouTube Live over RTMPS',
    server: 'fixed',
    keyPage: { label: 'YouTube Studio › Go live › Stream', url: 'https://studio.youtube.com' },
  },
  twitch: {
    info: { description: false, thumbnail: false, signIn: 'twitch' },
    name: 'Twitch',
    color: '#9146ff',
    titleLimit: 140,
    hasTitle: true,
    blurb: 'Nearest Twitch ingest',
    server: 'prefilled',
    defaultServer: 'rtmp://live.twitch.tv/app',
    keyPage: {
      label: 'Twitch Creator Dashboard › Settings › Stream',
      url: 'https://dashboard.twitch.tv/settings/stream',
    },
  },
  facebook: {
    info: { description: true, thumbnail: true, signIn: 'facebook' },
    descriptionLimit: 5000,
    // Meta: "The title of the live video. Maximum 254 characters."
    titleLimit: 254,
    name: 'Facebook',
    color: '#0866ff',
    hasTitle: true,
    blurb: 'Pages, profiles and groups',
    server: 'fixed',
    keyPage: {
      label: 'Facebook Live Producer › Streaming software',
      url: 'https://www.facebook.com/live/producer',
    },
  },
  kick: {
    info: { description: false, thumbnail: false, signIn: 'kick' },
    name: 'Kick',
    color: '#53fc18',
    hasTitle: true,
    blurb: 'Kick over RTMPS',
    server: 'required',
    keyPage: {
      label: 'Kick Creator Dashboard › Settings › Stream URL & Key',
      url: 'https://dashboard.kick.com',
    },
  },
  custom: {
    info: { description: false, thumbnail: false, signIn: null },
    name: 'Custom RTMP',
    color: '#a1a1aa',
    hasTitle: false,
    blurb: 'Any RTMP(S) server',
    server: 'required',
  },
  srt: {
    info: { description: false, thumbnail: false, signIn: null },
    name: 'SRT / UDP',
    color: '#38bdf8',
    hasTitle: false,
    blurb: 'Direct link to a receiver you run',
    server: 'address',
  },
};

export interface TitleFit {
  platform: PlatformId;
  length: number;
  limit: number | undefined;
  over: boolean;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Characters as people count them (an emoji, even a family or a flag, is one). */
/**
 * Whether a destination needs a stream key saved: not a direct link (its address is all), and not
 * a Facebook destination going live on a Page (Onda makes the live video and gets its key).
 */
export function needsStreamKey(d: { platform: PlatformId; page?: unknown }): boolean {
  if (PLATFORMS[d.platform].server === 'address') return false;
  return !(d.platform === 'facebook' && d.page);
}

export function titleLength(title: string): number {
  return Array.from(graphemes.segment(title.trim())).length;
}

/** How a title fits each platform that takes one (each platform once). */
export function titleFits(title: string, platforms: readonly PlatformId[]): TitleFit[] {
  const length = titleLength(title);
  return [...new Set(platforms)]
    .filter((p) => PLATFORMS[p].hasTitle)
    .map((platform) => {
      const limit = PLATFORMS[platform].titleLimit;
      return { platform, length, limit, over: limit !== undefined && length > limit };
    });
}

/** The tightest limit among these platforms (for the title field's counter). */
export function tightestLimit(platforms: readonly PlatformId[]): number | undefined {
  const limits = platforms.flatMap((p) => {
    const l = PLATFORMS[p].titleLimit;
    return l === undefined ? [] : [l];
  });
  return limits.length ? Math.min(...limits) : undefined;
}
