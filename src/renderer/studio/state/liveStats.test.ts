import { describe, expect, it } from 'vitest';
import type { IngestView, LiveStats } from '../contract';
import { youtubeProblem } from './liveStats';

const FINE: IngestView = {
  stream: 'active',
  health: 'good',
  issues: [],
  broadcast: 'live',
  privacy: 'public',
  autoStart: true,
  others: [],
};
const stats = (
  ingest: Partial<IngestView> | null,
  state: LiveStats['state'] = 'live',
): LiveStats => ({
  platform: 'youtube',
  state,
  viewers: null,
  likes: null,
  ...(ingest ? { ingest: { ...FINE, ...ingest } } : {}),
});
const kind = (s: LiveStats) => youtubeProblem(s)?.kind ?? null;

describe('what YouTube says about the stream', () => {
  it('nothing to say when it’s fine, unknown, or not streaming', () => {
    expect(kind(stats({}))).toBeNull();
    expect(kind(stats(null))).toBeNull();
    expect(kind(stats({ stream: 'inactive' }, 'off'))).toBeNull();
    expect(kind(stats({ health: 'ok' }))).toBeNull();
  });

  it('not receiving: no data at YouTube’s end', () => {
    expect(kind(stats({ stream: 'inactive', health: 'noData' }, 'noBroadcast'))).toBe(
      'notReceiving',
    );
    expect(kind(stats({ health: 'noData' }))).toBe('notReceiving');
  });

  it('receiving too little', () => {
    expect(kind(stats({ health: 'bad' }))).toBe('poor');
  });

  it('receiving, but the event waits for Go live in Studio', () => {
    expect(kind(stats({ broadcast: 'ready', autoStart: false }, 'noBroadcast'))).toBe('notStarted');
    expect(kind(stats({ broadcast: 'testing', autoStart: null }))).toBe('notStarted');
    expect(kind(stats({ broadcast: 'ready', autoStart: true }))).toBeNull();
  });

  it('receiving, but no event uses this key', () => {
    const p = youtubeProblem(stats({ broadcast: null, autoStart: null }, 'noBroadcast'));
    expect(p?.kind).toBe('noEvent');
    expect(p?.body).toContain('Go live');
    const other = youtubeProblem(
      stats({ broadcast: null, others: ['live (another key)'] }, 'noBroadcast'),
    );
    expect(other?.body).toContain('different stream key');
  });

  it('private: only the creator can see it', () => {
    expect(kind(stats({ privacy: 'private' }))).toBe('private');
  });
});
