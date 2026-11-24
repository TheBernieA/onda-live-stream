import {
  cleanStreamKey,
  isDirectUrl,
  isStreamKey,
  isStreamUrl,
  plausibleKey,
} from '../../../engine/addresses';
import { PLATFORMS, type PlatformId } from './platforms';

export interface DestinationForm {
  platform: PlatformId;
  name: string;
  /** The server address (or a direct link's receiver); ignored where the server is fixed. */
  server: string;
  /** What was typed or pasted as the key ('' = none typed). */
  key: string;
}

export interface CheckedDestination {
  problems: Partial<Record<'name' | 'server' | 'key', string>>;
  /** The server to save ('' when the platform's own is used). */
  server: string;
  /** The key to save, cleaned up; null when none was typed (keep the saved one, if any). */
  key: string | null;
}

const ENGINE_KIND = { youtube: 'youtube', facebook: 'facebook' } as const;

/**
 * Check a destination form with the engine's own rules. A key is needed unless one is already
 * saved; pasting a whole stream address is fine (the key is taken from its end).
 */
export function checkDestination(f: DestinationForm, hasSavedKey: boolean): CheckedDestination {
  const info = PLATFORMS[f.platform];
  const problems: CheckedDestination['problems'] = {};
  const name = f.name.trim();
  if (!name) problems.name = 'Give it a name.';
  else if (name.length > 60) problems.name = 'Keep the name under 60 characters.';

  const server = info.server === 'fixed' ? '' : f.server.trim();
  if (info.server === 'address') {
    if (!isDirectUrl(server)) problems.server = 'Use srt://host:port or udp://host:port.';
  } else if (info.server !== 'fixed' && !isStreamUrl(server)) {
    problems.server = server ? 'Use an rtmp:// or rtmps:// address.' : 'Paste the server address.';
  }

  if (info.server === 'address') return { problems, server, key: null };

  const typed = f.key.trim();
  const key = typed ? cleanStreamKey(typed) : '';
  if (!typed) {
    if (!hasSavedKey) problems.key = 'Paste your stream key.';
  } else if (!key || !isStreamKey(key)) {
    problems.key = 'That’s a server address, not a key. Copy the stream key itself.';
  } else if (
    !plausibleKey(
      f.platform === 'youtube' || f.platform === 'facebook' ? ENGINE_KIND[f.platform] : 'custom',
      key,
    )
  ) {
    problems.key = `That doesn’t look like a ${info.name} stream key. Check you copied the key, not the URL.`;
  }
  return { problems, server, key: typed ? key : null };
}

/**
 * Is this still the name Onda gave ("YouTube", "YouTube 2")? Then it may take the channel's own
 * name once the key's channel is known; a name the creator typed is kept.
 */
export function isDefaultName(name: string, platformName: string): boolean {
  const n = name.trim();
  if (n === '' || n === platformName) return true;
  const rest = n.startsWith(`${platformName} `) ? n.slice(platformName.length + 1) : '';
  return /^\d+$/.test(rest);
}
