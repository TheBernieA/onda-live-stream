import { describe, expect, it } from 'vitest';
import type { StreamStatus } from '../contract';
import { sessionTally } from './sessionTally';

const s = (o: Partial<StreamStatus>): StreamStatus =>
  ({ state: 'live', streaming: true, error: null, ...o }) as StreamStatus;

describe('what the session is doing', () => {
  it('reads the status the same way everywhere', () => {
    expect(sessionTally(null)).toBe('off');
    expect(sessionTally(s({ state: 'idle' }))).toBe('off');
    expect(sessionTally(s({ error: 'reconnecting' }))).toBe('reconnecting');
    expect(sessionTally(s({ state: 'starting' }))).toBe('starting');
    expect(sessionTally(s({ state: 'stopping' }))).toBe('stopping');
    expect(sessionTally(s({}))).toBe('live');
    expect(sessionTally(s({ streaming: false }))).toBe('rec');
  });
});
