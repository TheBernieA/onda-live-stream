import { describe, expect, it } from 'vitest';
import { decodeOsc, encodeOsc } from './osc';

describe('OSC', () => {
  it('a message goes out and comes back with its arguments', () => {
    const bytes = encodeOsc('/ch/01/eq/1/f', [
      { type: 'f', value: 0.5 },
      { type: 'i', value: 3 },
      { type: 's', value: 'Pulpit' },
    ]);
    expect(bytes.length % 4).toBe(0);
    expect(decodeOsc(bytes)).toEqual([{ address: '/ch/01/eq/1/f', args: [0.5, 3, 'Pulpit'] }]);
  });

  it('a query (no arguments) and nonsense', () => {
    expect(decodeOsc(encodeOsc('/info'))).toEqual([{ address: '/info', args: [] }]);
    expect(decodeOsc(new Uint8Array([1, 2, 3]))).toEqual([]);
  });
});
