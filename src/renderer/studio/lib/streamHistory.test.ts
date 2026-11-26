import { describe, expect, it } from 'vitest';
import type { StreamStatus } from '../contract';
import { addSample, connectionSummary, EMPTY_HISTORY } from './streamHistory';

const live = (o: Partial<StreamStatus> = {}): StreamStatus => ({
  state: 'live',
  streaming: true,
  recording: false,
  since: null,
  fps: 30,
  kbps: 5980.4,
  speed: 1,
  dropped: 0,
  delayMs: 120,
  adaptedKbps: null,
  silent: false,
  srt: null,
  destinations: [{ id: 'a', name: 'A', state: 'ok' }],
  recordingPath: null,
  error: null,
  pipeline: 'cpu',
  ...o,
});

describe('stream history', () => {
  it('late frames per sample, the lowered bitrate when lowered, seconds behind', () => {
    let h = addSample(EMPTY_HISTORY, live({ dropped: 4 }));
    h = addSample(h, live({ dropped: 10, adaptedKbps: 4200, delayMs: 2500 }));
    expect(h.late).toEqual([4, 6]);
    expect(h.kbps).toEqual([5980, 4200]);
    expect(h.delay).toEqual([0.12, 2.5]);
  });

  it('keeps two minutes', () => {
    let h = EMPTY_HISTORY;
    for (let i = 0; i < 70; i++) h = addSample(h, live());
    expect(h.fps).toHaveLength(60);
  });

  it('says how the channels are doing', () => {
    expect(connectionSummary(null).text).toBe('—');
    expect(connectionSummary(live()).text).toBe('On air');
    expect(connectionSummary(live({ error: 'reconnecting' })).tone).toBe('warn');
    expect(connectionSummary(live({ streaming: false, recording: true })).text).toBe(
      'Recording only',
    );
    const two = live({
      destinations: [
        { id: 'a', name: 'A', state: 'ok' },
        { id: 'b', name: 'B', state: 'failed' },
      ] as StreamStatus['destinations'],
    });
    expect(connectionSummary(two)).toEqual({ text: '1 of 2 on air', tone: 'warn' });
  });
});
