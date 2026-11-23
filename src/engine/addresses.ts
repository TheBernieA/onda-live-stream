/**
 * Destination addresses and stream keys: checking and cleaning what people type or paste. Pure
 * and free of Node, so the studio page checks a form with the same rules the engine uses.
 */
import type { StreamDestination } from './types';

type DestinationKind = StreamDestination['kind'];

/** Only RTMP(S) ingest addresses, with a host. */
export function isStreamUrl(url: string): boolean {
  if (!/^rtmps?:\/\/\S+$/i.test(url)) return false;
  try {
    return new URL(url).hostname.length > 0;
  } catch {
    return false;
  }
}

/** A direct link's address: srt://host:port or udp://host:port (options may follow a "?"). */
export function isDirectUrl(url: string): boolean {
  if (!/^(srt|udp):\/\/[\x21-\x7e]+$/i.test(url)) return false;
  try {
    // Read as http so the host and port are parsed the standard way.
    const u = new URL(url.replace(/^(srt|udp):/i, 'http:'));
    const port = Number(u.port);
    return u.hostname.length > 0 && port > 0 && port < 65536 && u.pathname === '/' && !u.username;
  } catch {
    return false;
  }
}

/** Which protocol a destination address uses ('rtmp' covers rtmps). */
export const protocolOf = (url: string): 'srt' | 'udp' | 'rtmp' =>
  /^srt:/i.test(url) ? 'srt' : /^udp:/i.test(url) ? 'udp' : 'rtmp';

/**
 * A direct link's address with what a low-delay link needs, unless the address already says:
 * network packets sized for MPEG-TS, and for SRT, calling the receiver with a 120 ms window for
 * resending lost packets (ffmpeg takes it in microseconds).
 */
export function directUrl(url: string): string {
  const [base = '', query = ''] = url.trim().split('?');
  const given = new Set(query.split('&').map((p) => p.split('=')[0]));
  const wanted: [string, string][] =
    protocolOf(base) === 'srt'
      ? [
          ['mode', 'caller'],
          ['latency', '120000'],
          ['pkt_size', '1316'],
        ]
      : [['pkt_size', '1316']];
  const add = wanted.filter(([k]) => !given.has(k)).map(([k, v]) => `${k}=${v}`);
  const all = [query, ...add].filter(Boolean).join('&');
  return all ? `${base}?${all}` : base;
}

/** A stream key: printable, no spaces or slashes (it goes at the end of a URL). */
export const isStreamKey = (key: string): boolean =>
  /^[\x21-\x7e]{1,300}$/.test(key) && !/[/\\]/.test(key);

/**
 * A stream key as people paste it, cleaned up: line breaks, spaces and invisible characters
 * (zero-width spaces, which web pages often carry along when copied) are removed, and when the
 * whole address was pasted ("rtmp://a.rtmp.youtube.com/live2/abcd-…") only the key at its end
 * is kept.
 */
export function cleanStreamKey(input: string): string {
  // Keep only printable ASCII: drops spaces, line breaks, invisible characters, and anything
  // exotic a web page slipped in.
  let k = input.replace(/[^\x21-\x7e]/g, '');
  // An address (or part of one) was pasted: the key is what follows the last slash.
  if (k.includes('/')) {
    k = k.replace(/\/+$/, '');
    k = k.slice(k.lastIndexOf('/') + 1);
    // Only the server address ("…/live2", YouTube's "Stream URL"): there's no key in it.
    if (['', 'live', 'live2', 'rtmp', 'app'].includes(k.toLowerCase()) || k.includes(':'))
      return '';
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(k)) return ''; // just a host name
  }
  return k.replace(/\\/g, '');
}

/**
 * What a rejected paste looked like, without its content: letters as "a", digits as "9", other
 * characters kept (so the log can show "aaaa://a.aaaa.aaa/aaaa9" but never a key).
 */
export const pasteShape = (input: string): string =>
  input
    .slice(0, 120)
    .replace(/[a-z]/gi, 'a')
    .replace(/[0-9]/g, '9')
    .replace(/[^\x20-\x7e]/g, '?');

/**
 * Could this be a key for that service? Catches the common mix-ups (the "Stream URL" pasted as
 * the key, a few stray characters) without knowing the exact format: YouTube's keys are groups
 * of letters and digits joined by dashes, 16 characters or more.
 */
export function plausibleKey(kind: DestinationKind, key: string): boolean {
  if (kind === 'youtube') {
    const groups = key.split('-');
    return key.length >= 16 && groups.length >= 2 && groups.every((g) => /^[a-z0-9]+$/i.test(g));
  }
  if (kind === 'facebook') return key.length >= 16;
  return true;
}
