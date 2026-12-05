import { create } from 'zustand';
import type {
  AccountPlatform,
  FacebookLiveResult,
  LiveStats,
  SilentReason,
  YouTubeEventResult,
} from '../contract';
import { useUiStore } from './ui';

interface LiveStatsState {
  /** The newest readings per platform (absent: none yet). */
  stats: Partial<Record<AccountPlatform, LiveStats>>;
}

/** Viewers and likes from main, while live on a signed-in platform. */
export const useLiveStatsStore = create<LiveStatsState>()(() => ({ stats: {} }));

/** Listen for readings (App does, for the page's life). */
export function followLiveStats(): () => void {
  return window.onda.liveStats.on((s) =>
    useLiveStatsStore.setState((st) => ({ stats: { ...st.stats, [s.platform]: s } })),
  );
}

/** Why there are no readings, in words (null when there are, or nothing to say). */
export function liveStatsProblem(s: LiveStats | undefined): string | null {
  if (s?.platform === 'facebook') return facebookStatsProblem(s);
  switch (s?.state) {
    case 'otherChannel':
      return 'Your stream key is from a YouTube channel Onda isn’t connected to, so it can’t see the stream’s chat, viewers or likes. Connect that channel in the YouTube destination (Google asks which channel, Brand Accounts included).';
    case 'noBroadcast':
      return 'YouTube shows nothing live on the key’s channel yet.';
    case 'notConnected':
      return 'Connect your YouTube channel to see viewers and likes.';
    case 'quota':
      return 'YouTube’s daily API allowance is used up; readings come back tomorrow.';
    case 'error':
      return 'Can’t reach YouTube for the readings; retrying.';
    case 'live':
    case 'off':
    case undefined:
      return null;
  }
}

function facebookStatsProblem(s: LiveStats): string | null {
  switch (s.state) {
    case 'noBroadcast':
      return 'Onda hasn’t made the Page’s live video yet.';
    case 'notConnected':
    case 'otherChannel':
      return 'Facebook didn’t let Onda read the viewers. Connect Facebook again (in the destination) and allow every permission it asks for.';
    case 'quota':
    case 'error':
      return 'Can’t reach Facebook for the readings; retrying.';
    case 'live':
    case 'off':
      return null;
  }
}

export interface YouTubeProblem {
  /** Which problem (a notice is given once per kind). */
  kind: 'notReceiving' | 'poor' | 'noEvent' | 'notStarted' | 'private';
  title: string;
  body: string;
}

const UPLOAD_HELP =
  'Your upload isn’t carrying the stream: move closer to the router, use a wired connection, stop other uploads, or pick a lighter quality. A phone hotspot is often too unsteady for live video.';

/**
 * What YouTube itself says about the stream, when that isn't "fine". Onda shows "On air" as soon
 * as it is sending; this is the check that it reaches viewers. Null: fine, or YouTube didn't say.
 */
export function youtubeProblem(s: LiveStats | undefined): YouTubeProblem | null {
  const v = s?.ingest;
  if (!s || s.state === 'off' || !v) return null;
  if (v.stream === 'inactive' || v.stream === 'ready' || v.health === 'noData')
    return {
      kind: 'notReceiving',
      title: 'YouTube isn’t receiving your stream',
      body: `Onda is sending, but YouTube says nothing is arriving, so viewers see nothing. ${UPLOAD_HELP}`,
    };
  if (v.health === 'bad')
    return {
      kind: 'poor',
      title: 'YouTube gets too little of your stream',
      body: `YouTube rates the stream’s health as bad: viewers see buffering, or the stream may not show as live. ${UPLOAD_HELP}`,
    };
  if (v.stream === 'active' && v.broadcast === null && s.state !== 'live')
    return {
      kind: 'noEvent',
      title: 'YouTube receives your stream but isn’t showing it',
      body: v.others.length
        ? 'Your YouTube live event uses a different stream key from the one Onda sends to. In YouTube Studio › Go live › Stream, check which key is selected and use that one in Onda (Channels › YouTube › stream key), or select Onda’s key there.'
        : 'No YouTube live event uses the stream key Onda sends to, and Onda couldn’t make one (see the notice before this). Open YouTube Studio › Go live (it creates the event), check the stream key selected there is the one Onda uses, and make sure live streaming is enabled on the channel.',
    };
  if ((v.broadcast === 'ready' || v.broadcast === 'testing') && v.autoStart !== true)
    return {
      kind: 'notStarted',
      title: 'Your YouTube event hasn’t started',
      body: 'YouTube is receiving the stream, but the event is waiting for you: press Go live in YouTube Studio (or turn on Auto-start in the event’s settings).',
    };
  if (v.privacy === 'private')
    return {
      kind: 'private',
      title: 'Your YouTube stream is private',
      body: 'Only you can see it. Change its visibility in YouTube Studio for viewers to find it.',
    };
  return null;
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());

const PRIVACY_WORD = { public: 'public', unlisted: 'unlisted', private: 'private' } as const;

/** Why subscribers won't hear about it, and what changes that. */
const SILENT_WHY: Record<SilentReason, string> = {
  madeForKids:
    'YouTube treats it as made for kids, and turns notifications off for that. The channel’s default audience is in YouTube Studio › Settings › Channel › Advanced settings.',
  unlisted: 'It’s unlisted, and YouTube notifies subscribers only about public streams.',
  private: 'It’s private, and YouTube notifies subscribers only about public streams.',
};

/** What to tell the creator about the YouTube event on going live (null: nothing to say). */
export function youtubeEventNotice(
  r: YouTubeEventResult,
): { tone: 'info' | 'error'; title: string; body: string } | null {
  if (r.state !== 'failed' && r.silent)
    return {
      tone: 'error',
      title: `Subscribers won’t be notified (${r.channel})`,
      body: `The stream goes live, but ${SILENT_WHY[r.silent].replace(/^It/, 'it')}`,
    };
  switch (r.state) {
    case 'created':
      return {
        tone: 'info',
        title: 'YouTube event created',
        body: `${r.channel} had no live event for this stream key, so Onda made one (${PRIVACY_WORD[r.privacy]}). It starts as the video arrives and ends when you end the stream.`,
      };
    case 'existing':
      return null;
    case 'failed':
      return {
        tone: 'error',
        title: 'Couldn’t create the YouTube event',
        body: `${r.reason} Viewers won’t see the stream until an event uses this key: YouTube Studio › Go live makes one.`,
      };
  }
}

/** Tells the creator what Onda did about the YouTube event (for as long as the page is open). */
export function followYouTubeEvents(): () => void {
  return window.onda.youtubeEvent.on((r) => {
    const n = youtubeEventNotice(r);
    if (n) useUiStore.getState().notify(n);
  });
}

/** What to tell the creator about a Facebook Page's live video on going live. */
export function facebookLiveNotice(r: FacebookLiveResult): {
  tone: 'info' | 'error';
  title: string;
  body: string;
} {
  return r.state === 'created'
    ? {
        tone: 'info',
        title: 'Live on Facebook',
        body: `Onda made the live video on ${r.page}. It ends when you end the stream and stays on the Page as a video.`,
      }
    : {
        tone: 'error',
        title: `Couldn’t go live on ${r.page}`,
        body: r.reason,
      };
}

/** Tells the creator what Onda did on each Facebook Page (for as long as the page is open). */
export function followFacebookLive(): () => void {
  return window.onda.facebook.onLive((r) => useUiStore.getState().notify(facebookLiveNotice(r)));
}
