import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { salvage } from './salvage';

const Item = z.object({ id: z.string(), x: z.number().min(0).max(1) });
const Studio = z.object({
  title: z.string().max(10),
  scenes: z
    .array(z.object({ id: z.string() }))
    .min(1)
    .max(3),
  items: z.record(z.string(), z.array(Item)).prefault({}),
  zoom: z.number().min(1).prefault(1),
});

describe('salvage', () => {
  it('keeps a valid value as it is', () => {
    const ok = { title: 'Hi', scenes: [{ id: 'a' }], items: {}, zoom: 2 };
    expect(salvage(Studio, ok)).toEqual(ok);
  });

  it('drops only the bad item, keeping the rest of the studio', () => {
    const saved = {
      title: 'Hi',
      scenes: [{ id: 'a' }],
      items: {
        a: [
          { id: '1', x: 0.5 },
          { id: '2', x: -0.01 },
        ],
      },
      zoom: 2,
    };
    expect(salvage(Studio, saved)).toEqual({ ...saved, items: { a: [{ id: '1', x: 0.5 }] } });
  });

  it('a bad field with a default takes its default', () => {
    const saved = { title: 'Hi', scenes: [{ id: 'a' }], items: {}, zoom: 0 };
    expect(salvage(Studio, saved)).toMatchObject({ title: 'Hi', zoom: 1 });
  });

  it('too many entries keeps the first ones that fit', () => {
    const saved = { title: 'Hi', scenes: [1, 2, 3, 4, 5].map((n) => ({ id: `${n}` })), items: {} };
    expect((salvage(Studio, saved) as { scenes: unknown[] }).scenes).toHaveLength(3);
  });

  it('gives up when a required field can’t be saved', () => {
    expect(salvage(Studio, { title: 'x'.repeat(20), scenes: [{ id: 'a' }] })).toBeUndefined();
    expect(salvage(Studio, 'nonsense')).toBeUndefined();
  });

  it('a bad field with no default takes the fallback (the store’s own value)', () => {
    const Logo = z.object({ size: z.number().max(0.5), name: z.string() });
    const S = z.object({ logo: Logo, title: z.string() });
    const saved = { logo: { size: 0.9, name: 'mine' }, title: 'Show' };
    const fallback = { logo: { size: 0.1, name: '' }, title: '' };
    expect(salvage(S, saved, fallback)).toEqual({
      logo: { size: 0.1, name: 'mine' },
      title: 'Show',
    });
  });
});
