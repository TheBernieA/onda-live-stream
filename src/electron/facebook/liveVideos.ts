import { z } from 'zod';
import type { Logger } from '../../engine/logger';
import type { FacebookLiveResult, LiveInfo, LiveInfoResult } from '../ipcContract';
import {
  facebookFailure,
  GraphError,
  graphDelete,
  graphGet,
  graphPost,
  GRAPH_API,
  type Fetch,
} from './graph';

/**
 * The Facebook live video for each Page Onda streams to: made when the stream starts (title and
 * description from the studio), streamed to through the address Facebook gives back (so nothing
 * is pasted), and ended when the stream ends. The stream key in that address is used for this
 * session only: never saved, never sent to a page, never logged.
 *
 * Stream info applied before going live makes it early, as an unpublished draft (Facebook's
 * status UNPUBLISHED: only the Page's admins see it), so the creator can check the title,
 * description and thumbnail on Facebook first. Going live publishes that same draft; a draft
 * never used is deleted when Onda quits.
 */

/** Facebook's secure ingest; a live video's address starts with it and ends with the key. */
export const FACEBOOK_INGEST = 'rtmps://live-api-s.facebook.com:443/rtmp/';

/** Facebook's limits for a live video's title ("Maximum 254 characters") and description. */
export const TITLE_MAX = 254;
const DESCRIPTION_MAX = 5000;

/** What Facebook keeps on a live video (read back after applying), and the video behind it. */
const StoredSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  video: z.object({ id: z.string().min(1) }).optional(),
});

const ThumbnailsSchema = z.object({
  data: z.array(z.object({ is_preferred: z.boolean().optional() })).default([]),
});

/** The same text, give or take spaces at the ends (Facebook trims). */
const same = (a: string | undefined, b: string): boolean => (a ?? '').trim() === b.trim();

const PermalinkSchema = z.object({ permalink_url: z.string().min(1).optional() });

const LiveVideoSchema = z.object({
  id: z.string().min(1),
  secure_stream_url: z.string().min(1).optional(),
  stream_url: z.string().min(1).optional(),
});

/** The stream key in a live video's address (what follows /rtmp/), or null. */
export function streamKeyOf(address: string): string | null {
  const at = address.indexOf('/rtmp/');
  if (at < 0) return null;
  const key = address.slice(at + '/rtmp/'.length).trim();
  return key || null;
}

export interface FacebookTarget {
  /** The studio's destination. */
  destinationId: string;
  pageId: string;
  pageName: string;
}

export interface FacebookLiveDeps {
  /** A Page access token (main only), or null when the Page isn't reachable any more. */
  pageToken: (pageId: string) => Promise<string | null>;
  fetch: Fetch;
  post: (r: FacebookLiveResult) => void;
  log: Logger;
}

interface Made {
  videoId: string;
  pageId: string;
  key: string;
  /** A draft (unpublished, made by Apply before going live) or the live video being streamed. */
  state: 'draft' | 'live';
  /** Where to see it on Facebook (a draft's link for the creator to check it). */
  link: string | null;
}

/**
 * `prepare` on going live (before ffmpeg starts: the keys it hands out are where the stream
 * goes), `keyFor` while streaming (restarts and reconnects reuse the same live video), `finish`
 * when the stream ends. One step at a time.
 */
export class FacebookLive {
  private made = new Map<string, Made>();
  /** Why a destination's live video couldn't be made when going live (in the creator's words). */
  private refused = new Map<string, string>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly d: FacebookLiveDeps) {}

  /** The stream key for this destination's live video, while it's live (never a draft's). */
  keyFor(destinationId: string): string | null {
    const m = this.made.get(destinationId);
    return m?.state === 'live' ? m.key : null;
  }

  /** The live videos being streamed now (their comments are the chat). */
  liveVideos(): { videoId: string; pageId: string }[] {
    return [...this.made.values()]
      .filter((m) => m.state === 'live')
      .map((m) => ({ videoId: m.videoId, pageId: m.pageId }));
  }

  /** Drafts are waiting (quitting deletes them, so it waits for that). */
  get hasDrafts(): boolean {
    return [...this.made.values()].some((m) => m.state === 'draft');
  }

  /** Make a live video on each Page (a destination that already has one keeps it). */
  prepare(
    targets: readonly FacebookTarget[],
    info: { title: string; description: string },
  ): Promise<void> {
    return this.step(async () => {
      for (const t of targets) {
        const had = this.made.get(t.destinationId);
        if (had?.state === 'live') continue;
        try {
          if (had && (await this.publish(had, t, info))) continue;
          const token = await this.d.pageToken(t.pageId);
          if (!token) {
            this.d.post({
              state: 'failed',
              page: t.pageName,
              reason: 'Onda isn’t connected to this Page any more. Connect Facebook again.',
            });
            continue;
          }
          const fields: Record<string, string> = { status: 'LIVE_NOW' };
          const title = info.title.trim().slice(0, TITLE_MAX);
          const description = info.description.trim().slice(0, DESCRIPTION_MAX);
          if (title) fields.title = title;
          if (description) fields.description = description;
          const video = LiveVideoSchema.parse(
            await graphPost(
              this.d.fetch,
              token,
              `/${encodeURIComponent(t.pageId)}/live_videos`,
              fields,
            ),
          );
          const address = video.secure_stream_url ?? video.stream_url ?? '';
          const key = streamKeyOf(address);
          if (!key) throw new Error('no stream address');
          if (!address.startsWith(FACEBOOK_INGEST))
            // Still Facebook's: the key works on its secure ingest. Noted for when it changes.
            this.d.log.warn('facebook live video on another ingest', {
              host: hostOf(address),
            });
          this.refused.delete(t.destinationId);
          this.made.set(t.destinationId, {
            videoId: video.id,
            pageId: t.pageId,
            key,
            state: 'live',
            link: null,
          });
          this.d.log.info('facebook live video made', { page: t.pageId, video: video.id });
          this.d.post({ state: 'created', page: t.pageName, videoId: video.id });
        } catch (err) {
          this.d.log.warn('facebook live video failed', {
            page: t.pageId,
            reason: err instanceof Error ? err.message : 'unknown',
          });
          this.refused.set(t.destinationId, facebookFailure(err));
          this.d.post({ state: 'failed', page: t.pageName, reason: facebookFailure(err) });
        }
      }
    });
  }

  /**
   * Going live with a draft made by Apply: publish that same live video (what the creator checked
   * is what goes out). False when it can't be (another Page now, or Facebook refuses: the draft is
   * deleted and a fresh live video made as usual).
   */
  private async publish(
    draft: Made,
    t: FacebookTarget,
    info: { title: string; description: string },
  ): Promise<boolean> {
    const token = await this.d.pageToken(draft.pageId).catch(() => null);
    if (token && draft.pageId === t.pageId) {
      try {
        const fields: Record<string, string> = {
          status: 'LIVE_NOW',
          description: info.description.trim().slice(0, DESCRIPTION_MAX),
        };
        const title = info.title.trim().slice(0, TITLE_MAX);
        if (title) fields.title = title;
        await graphPost(this.d.fetch, token, `/${encodeURIComponent(draft.videoId)}`, fields);
        draft.state = 'live';
        this.d.log.info('facebook draft published', { page: t.pageId, video: draft.videoId });
        this.d.post({ state: 'created', page: t.pageName, videoId: draft.videoId });
        return true;
      } catch (err) {
        this.d.log.warn('facebook draft not published; making a new live video', {
          video: draft.videoId,
          reason: err instanceof Error ? err.message : 'unknown',
        });
      }
    }
    this.made.delete(t.destinationId);
    if (token) await this.remove(token, draft.videoId);
    return false;
  }

  /** A draft live video on the Page (unpublished: only its admins see it), for Apply. */
  private async makeDraft(
    token: string,
    t: { destinationId: string; pageId: string },
    info: LiveInfo,
  ): Promise<Made> {
    const fields: Record<string, string> = { status: 'UNPUBLISHED' };
    const title = info.title.trim().slice(0, TITLE_MAX);
    const description = info.description.trim().slice(0, DESCRIPTION_MAX);
    if (title) fields.title = title;
    if (description) fields.description = description;
    const video = LiveVideoSchema.parse(
      await graphPost(this.d.fetch, token, `/${encodeURIComponent(t.pageId)}/live_videos`, fields),
    );
    const key = streamKeyOf(video.secure_stream_url ?? video.stream_url ?? '');
    if (!key) throw new Error('no stream address');
    const made: Made = {
      videoId: video.id,
      pageId: t.pageId,
      key,
      state: 'draft',
      link: await this.linkOf(token, video.id),
    };
    this.made.set(t.destinationId, made);
    this.d.log.info('facebook draft made', { page: t.pageId, video: video.id });
    return made;
  }

  /** Where a live video is on Facebook (null if Facebook doesn't say). */
  private async linkOf(token: string, videoId: string): Promise<string | null> {
    try {
      const { permalink_url: url } = PermalinkSchema.parse(
        await graphGet(this.d.fetch, token, `/${encodeURIComponent(videoId)}?fields=permalink_url`),
      );
      if (!url) return null;
      if (url.startsWith('https://')) return url;
      return `https://www.facebook.com${url.startsWith('/') ? '' : '/'}${url}`;
    } catch {
      return null;
    }
  }

  /** Delete a live video Onda made (a draft never used); best effort. */
  private async remove(token: string, videoId: string): Promise<void> {
    try {
      await graphDelete(this.d.fetch, token, `/${encodeURIComponent(videoId)}`);
      this.d.log.info('facebook draft deleted', { video: videoId });
    } catch (err) {
      this.d.log.warn('facebook draft not deleted', {
        video: videoId,
        reason: err instanceof Error ? err.message : 'unknown',
      });
    }
  }

  /** Quitting: delete the drafts that never went live (they'd sit on the Page otherwise). */
  discardDrafts(): Promise<void> {
    return this.step(async () => {
      for (const [id, m] of [...this.made]) {
        if (m.state !== 'draft') continue;
        this.made.delete(id);
        const token = await this.d.pageToken(m.pageId).catch(() => null);
        if (token) await this.remove(token, m.videoId);
      }
    });
  }

  /**
   * Put the stream info on these destinations' live videos while they're live: title and
   * description on the live video, the picture as the thumbnail of the video behind it. A
   * destination not live yet gets it when it goes live (the title and description at creation,
   * the thumbnail by the apply that follows going live).
   */
  update(
    targets: readonly { destinationId: string; pageId: string }[],
    info: LiveInfo,
    thumbnail: (mediaId: string) => Promise<{ bytes: Buffer; mime: string } | null>,
    /** Not live: make (or update) an unpublished draft to check it on Facebook first. */
    opts: { draft?: boolean } = {},
  ): Promise<LiveInfoResult[]> {
    return this.step(async () => {
      const out: LiveInfoResult[] = [];
      for (const t of targets) {
        let m = this.made.get(t.destinationId);
        const base = { platform: 'facebook' as const, channelId: t.pageId };
        if (m?.state === 'draft' && m.pageId !== t.pageId) {
          // The destination goes to another Page now: that draft is no use.
          this.made.delete(t.destinationId);
          const old = await this.d.pageToken(m.pageId).catch(() => null);
          if (old) await this.remove(old, m.videoId);
          m = undefined;
        }
        if (!m && !opts.draft) {
          // Live, but its live video couldn't be made: nothing streams there; say why.
          const why = this.refused.get(t.destinationId);
          out.push(
            why
              ? {
                  ...base,
                  state: 'failed',
                  applied: [],
                  reason: `Facebook refused to make the Page’s live video, so nothing streams there. ${why}`,
                }
              : {
                  ...base,
                  state: 'noBroadcast',
                  applied: [],
                  reason: 'Onda puts it on the Page’s live video when you go live.',
                },
          );
          continue;
        }
        const token = await this.d.pageToken(m?.pageId ?? t.pageId).catch(() => null);
        if (token && !m) {
          try {
            m = await this.makeDraft(token, t, info);
          } catch (err) {
            this.d.log.warn('facebook draft failed', {
              page: t.pageId,
              reason: err instanceof Error ? err.message : 'unknown',
            });
            out.push({ ...base, state: 'failed', applied: [], reason: facebookFailure(err) });
            continue;
          }
        }
        if (!token || !m) {
          out.push({
            ...base,
            state: 'notConnected',
            applied: [],
            reason: 'Onda isn’t connected to this Page any more. Connect Facebook again.',
          });
          continue;
        }
        const applied: LiveInfoResult['applied'] = [];
        const problems: string[] = [];
        const title = info.title.trim().slice(0, TITLE_MAX);
        const description = info.description.trim().slice(0, DESCRIPTION_MAX);
        let sent = false;
        try {
          const fields: Record<string, string> = { description };
          if (title) fields.title = title;
          await graphPost(this.d.fetch, token, `/${encodeURIComponent(m.videoId)}`, fields);
          sent = true;
        } catch (err) {
          problems.push(facebookFailure(err));
        }
        // Read back what Facebook kept: "applied" means it's there, not only that it said OK.
        const stored = await this.stored(token, m.videoId);
        if (sent) {
          if (!stored) {
            if (title) applied.push('title');
            applied.push('description');
          } else {
            if (title && same(stored.title, title)) applied.push('title');
            else if (title)
              problems.push(`Facebook shows the title as “${stored.title ?? ''}”, not yours.`);
            if (same(stored.description, description)) applied.push('description');
            else problems.push('Facebook didn’t keep the description.');
          }
        }
        if (info.thumbnailId) {
          try {
            const image = await thumbnail(info.thumbnailId);
            if (!image) problems.push('The thumbnail picture couldn’t be read.');
            else {
              const videoId = stored?.video?.id ?? (await this.videoBehind(token, m.videoId));
              await this.setThumbnail(token, videoId, image);
              if (await this.hasPreferredThumbnail(token, videoId)) applied.push('thumbnail');
              else
                problems.push(
                  'Facebook took the thumbnail but isn’t showing it on the video yet. Try Apply again in a minute.',
                );
            }
          } catch (err) {
            problems.push(
              err instanceof GraphError && err.permission
                ? 'Facebook didn’t let Onda set the thumbnail. Connect Facebook again (in the destination) and allow every permission it asks for. Title and description still apply.'
                : facebookFailure(err),
            );
          }
        }
        if (problems.length)
          this.d.log.warn('facebook stream info partly applied', { video: m.videoId, problems });
        out.push({
          ...base,
          state: problems.length === 0 ? 'applied' : applied.length ? 'partly' : 'failed',
          applied,
          ...(problems.length ? { reason: problems.join(' ') } : {}),
          ...(m.state === 'draft' ? { draft: { link: m.link } } : {}),
        });
      }
      return out;
    });
  }

  /** What Facebook keeps on a live video now; null when it can't be read (not verified). */
  private async stored(
    token: string,
    liveVideoId: string,
  ): Promise<z.infer<typeof StoredSchema> | null> {
    try {
      return StoredSchema.parse(
        await graphGet(
          this.d.fetch,
          token,
          `/${encodeURIComponent(liveVideoId)}?fields=title,description,video`,
        ),
      );
    } catch (err) {
      this.d.log.warn('facebook stream info not verified', {
        video: liveVideoId,
        reason: err instanceof Error ? err.message : 'unknown',
      });
      return null;
    }
  }

  /** The video behind a live video (its thumbnails live there). */
  private async videoBehind(token: string, liveVideoId: string): Promise<string> {
    const { video } = StoredSchema.parse(
      await graphGet(this.d.fetch, token, `/${encodeURIComponent(liveVideoId)}?fields=video`),
    );
    if (!video) throw new Error('no video behind the live video');
    return video.id;
  }

  /** Facebook lists a preferred thumbnail on the video (ours, just uploaded). */
  private async hasPreferredThumbnail(token: string, videoId: string): Promise<boolean> {
    try {
      const { data } = ThumbnailsSchema.parse(
        await graphGet(
          this.d.fetch,
          token,
          `/${encodeURIComponent(videoId)}/thumbnails?fields=is_preferred`,
        ),
      );
      return data.some((t) => t.is_preferred === true);
    } catch {
      return true; // can't read them back: Facebook said yes to the upload
    }
  }

  /** The picture as the preferred thumbnail of a video. */
  private async setThumbnail(
    token: string,
    videoId: string,
    image: { bytes: Buffer; mime: string },
  ): Promise<void> {
    const form = new FormData();
    form.append('is_preferred', 'true');
    form.append(
      'source',
      new Blob([new Uint8Array(image.bytes)], { type: image.mime }),
      image.mime === 'image/png' ? 'thumbnail.png' : 'thumbnail.jpg',
    );
    const res = await this.d.fetch(`${GRAPH_API}/${encodeURIComponent(videoId)}/thumbnails`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        error?: { code?: number; error_subcode?: number; type?: string };
      };
      throw new GraphError(
        res.status,
        body.error?.code ?? 0,
        body.error?.error_subcode ?? 0,
        body.error?.type ?? '',
      );
    }
  }

  /** The stream ended: end every live video Onda made (they stay on the Page as videos). */
  finish(): Promise<void> {
    return this.step(async () => {
      this.refused.clear();
      // Drafts stay for the next time (going live publishes them; quitting deletes them).
      const all = [...this.made].filter(([, m]) => m.state === 'live');
      for (const [id] of all) this.made.delete(id);
      for (const [, m] of all) {
        try {
          const token = await this.d.pageToken(m.pageId);
          if (token)
            await graphPost(this.d.fetch, token, `/${encodeURIComponent(m.videoId)}`, {
              end_live_video: 'true',
            });
          this.d.log.info('facebook live video ended', { video: m.videoId });
        } catch (err) {
          // Facebook ends it by itself a few minutes after the video stops arriving.
          this.d.log.warn('facebook live video not ended', {
            video: m.videoId,
            reason: err instanceof Error ? err.message : 'unknown',
          });
        }
      }
    });
  }

  private step<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.catch(() => undefined).then(fn);
    this.queue = run;
    return run;
  }
}

function hostOf(address: string): string {
  try {
    return new URL(address).host;
  } catch {
    return '';
  }
}
