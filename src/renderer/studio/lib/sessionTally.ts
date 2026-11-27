import type { StreamStatus } from '../contract';

/** What the session is doing, as the top bar and the Health panel both say it. */
export type Tally = 'reconnecting' | 'starting' | 'stopping' | 'live' | 'rec' | 'off';

export function sessionTally(s: StreamStatus | null): Tally {
  if (!s || s.state === 'idle') return 'off';
  if (s.error === 'reconnecting') return 'reconnecting';
  if (s.state === 'starting') return 'starting';
  if (s.state === 'stopping') return 'stopping';
  return s.streaming ? 'live' : 'rec';
}

export const TALLY_LABEL: Record<Tally, string> = {
  reconnecting: 'RECONNECTING',
  starting: 'CONNECTING',
  stopping: 'ENDING',
  live: 'LIVE',
  rec: 'REC',
  off: 'OFFLINE',
};

/** Its colour: on air red, in between amber, otherwise quiet. */
export const TALLY_TONE: Record<Tally, 'live' | 'warn' | 'muted'> = {
  reconnecting: 'warn',
  starting: 'warn',
  stopping: 'muted',
  live: 'live',
  rec: 'live',
  off: 'muted',
};

/** On its way somewhere (shown with "…"). */
export const inTransition = (t: Tally): boolean =>
  t === 'reconnecting' || t === 'starting' || t === 'stopping';
