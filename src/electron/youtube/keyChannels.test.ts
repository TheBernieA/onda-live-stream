import { describe, expect, it } from 'vitest';
import type { Logger } from '../../engine/logger';
import { KeyChannels } from './keyChannels';

const quiet: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  child: () => quiet,
};

/** Two channels of one Google account, each with its own keys; a store of destination keys. */
function setup(o: { failing?: string; liveOff?: string } = {}) {
  const keysOf: Record<string, { id: string; title: string; key: string }[]> = {
    A: [{ id: 'a1', title: 'Default stream key', key: 'aaaa-1111' }],
    B: [
      { id: 'b1', title: 'Default stream key', key: 'bbbb-2222' },
      { id: 'b2', title: 'Church', key: 'bbbb-3333' },
    ],
  };
  const saved = new Map<string, string>();
  let reads = 0;
  let now = 0;
  const kc = new KeyChannels({
    channels: () =>
      Promise.resolve([
        { id: 'A', name: 'Personal' },
        { id: 'B', name: 'Brand' },
      ]),
    accessToken: (id) => Promise.resolve(`token-${id}`),
    dropToken: () => undefined,
    getKey: (id) => Promise.resolve(saved.get(id) ?? null),
    saveKey: (id, key) => Promise.resolve(void saved.set(id, key)),
    fetch: ((_url: string, init?: RequestInit) => {
      reads++;
      const auth = (init?.headers as Record<string, string>).Authorization ?? '';
      const ch = auth.replace('Bearer token-', '');
      if (ch === o.failing)
        return Promise.resolve(new Response(JSON.stringify({ error: {} }), { status: 500 }));
      if (ch === o.liveOff)
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 403, errors: [{ reason: 'liveStreamingNotEnabled' }] },
            }),
            { status: 403 },
          ),
        );
      const items = (keysOf[ch] ?? []).map((s) => ({
        id: s.id,
        snippet: { title: s.title },
        cdn: { ingestionInfo: { streamName: s.key } },
      }));
      return Promise.resolve(new Response(JSON.stringify({ items }), { status: 200 }));
    }) as unknown as typeof fetch,
    log: quiet,
    now: () => now,
  });
  return { kc, saved, keysOf, reads: () => reads, advance: (ms: number) => (now += ms) };
}

describe('KeyChannels', () => {
  it('names the channel a pasted key belongs to, among several on one account', async () => {
    const t = setup();
    expect(await t.kc.ofKey(' bbbb-3333 ')).toEqual({
      state: 'channel',
      platform: 'youtube',
      id: 'B',
      name: 'Brand',
      streamId: 'b2',
    });
    expect(await t.kc.ofKey('aaaa-1111')).toMatchObject({ state: 'channel', id: 'A' });
  });

  it('a key no connected channel has is "other"; one that can’t be checked is "unknown"', async () => {
    expect(await setup().kc.ofKey('zzzz-9999')).toEqual({ state: 'other' });
    expect(await setup({ failing: 'B' }).kc.ofKey('zzzz-9999')).toEqual({ state: 'unknown' });
    // Found on a channel that answered, even while another one fails.
    expect(await setup({ failing: 'B' }).kc.ofKey('aaaa-1111')).toMatchObject({ id: 'A' });
  });

  it('reads each channel’s keys once, and again for a key it hasn’t seen (a new one)', async () => {
    const t = setup();
    await t.kc.ofKey('aaaa-1111');
    await t.kc.ofKey('bbbb-2222');
    expect(t.reads()).toBe(2);
    t.keysOf.A?.push({ id: 'a2', title: 'New', key: 'new-key' });
    t.advance(30_000);
    expect(await t.kc.ofKey('new-key')).toMatchObject({ id: 'A' });
  });

  it('lists a channel’s keys by name and saves the chosen one for a destination', async () => {
    const t = setup();
    expect(await t.kc.streamKeys('B')).toEqual([
      { id: 'b1', title: 'Default stream key' },
      { id: 'b2', title: 'Church' },
    ]);
    expect(await t.kc.useStreamKey('dest-1', 'B', 'b2')).toBe(true);
    expect(t.saved.get('dest-1')).toBe('bbbb-3333');
    expect(await t.kc.ofDestination('dest-1')).toMatchObject({ id: 'B', name: 'Brand' });
    expect(await t.kc.useStreamKey('dest-1', 'B', 'gone')).toBe(false);
    expect(await t.kc.ofDestination('dest-2')).toEqual({ state: 'noKey' });
  });

  it('says when a channel hasn’t got live streaming turned on (not a connection problem)', async () => {
    expect(await setup({ liveOff: 'B' }).kc.streamKeys('B')).toBe('liveOff');
    expect(await setup({ failing: 'B' }).kc.streamKeys('B')).toBeNull();
  });
});
