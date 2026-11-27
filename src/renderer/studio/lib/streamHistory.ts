import type { StreamStatus } from '../contract';

/** Two minutes of readings, one every 2 s (as the computer's). */
export const STREAM_HISTORY = 60;

export interface StreamHistory {
  kbps: number[];
  fps: number[];
  /** Frames sent late in each 2 s. */
  late: number[];
  /** Seconds behind live. */
  delay: number[];
  speed: number[];
  /** The total late count at the last sample (to take differences). */
  lastDropped: number;
}

export const EMPTY_HISTORY: StreamHistory = {
  kbps: [],
  fps: [],
  late: [],
  delay: [],
  speed: [],
  lastDropped: 0,
};

/** A history with the newest reading added and the oldest dropped past STREAM_HISTORY. */
export const keep = (list: number[], v: number): number[] => [...list.slice(1 - STREAM_HISTORY), v];

/** The bitrate actually going out: the lowered target while lowered, else ffmpeg's reading. */
export const sentKbps = (s: StreamStatus): number => s.adaptedKbps ?? Math.round(s.kbps);

/** Add one sample of a live session (pure; tested). */
export function addSample(h: StreamHistory, s: StreamStatus): StreamHistory {
  return {
    kbps: keep(h.kbps, sentKbps(s)),
    fps: keep(h.fps, Math.round(s.fps)),
    late: keep(h.late, Math.max(0, s.dropped - h.lastDropped)),
    delay: keep(h.delay, (s.delayMs ?? 0) / 1000),
    speed: keep(h.speed, s.speed),
    lastDropped: s.dropped,
  };
}

/** How the channels are doing, in a word or two, and whether that's a worry. */
export function connectionSummary(s: StreamStatus | null): {
  text: string;
  tone: 'ok' | 'warn' | 'bad' | 'none';
} {
  if (!s || s.state === 'idle') return { text: '—', tone: 'none' };
  if (!s.streaming) return { text: 'Recording only', tone: 'none' };
  if (s.error === 'reconnecting') return { text: 'Reconnecting', tone: 'warn' };
  const all = s.destinations.length;
  const ok = s.destinations.filter((d) => d.state === 'ok').length;
  const failed = s.destinations.filter((d) => d.state === 'failed').length;
  if (s.state === 'starting' || s.destinations.some((d) => d.state === 'connecting'))
    return { text: 'Connecting', tone: 'warn' };
  if (failed && !ok) return { text: 'Not connected', tone: 'bad' };
  if (failed) return { text: `${ok} of ${all} on air`, tone: 'warn' };
  return { text: all === 1 ? 'On air' : `All ${all} on air`, tone: 'ok' };
}
