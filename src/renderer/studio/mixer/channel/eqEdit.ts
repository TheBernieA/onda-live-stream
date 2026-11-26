import type { Channel, CutSlope, Eq, EqBand } from '../../audio/mixerModel';
import { useMixerStore } from '../../state/mixer';

/**
 * Changes to a channel's processing, always made to the channel as it is now (a held key or a
 * fast drag outruns React's renders) and never to a locked one.
 */

/** The channel now (null: gone, or locked). */
function live(id: string): Channel | null {
  const ch = useMixerStore.getState().channels.find((c) => c.id === id);
  return ch && !ch.locked ? ch : null;
}

export function setEq(id: string, patch: Partial<Eq>): void {
  const ch = live(id);
  if (ch) useMixerStore.getState().update(id, { eq: { ...ch.eq, ...patch } });
}

export function setBand(id: string, i: number, patch: Partial<EqBand>): void {
  const ch = live(id);
  if (!ch) return;
  setEq(id, { bands: ch.eq.bands.map((b, n) => (n === i ? { ...b, ...patch } : b)) });
}

/** The low or high cut: its frequency, slope, or on/off. */
export function setCut(
  id: string,
  which: 'hpf' | 'lpf',
  p: { hz?: number; on?: boolean; slope?: CutSlope },
): void {
  setEq(
    id,
    which === 'hpf'
      ? {
          ...(p.hz !== undefined ? { lowCutHz: p.hz } : {}),
          ...(p.on !== undefined ? { lowCut: p.on } : {}),
          ...(p.slope !== undefined ? { lowCutSlope: p.slope } : {}),
        }
      : {
          ...(p.hz !== undefined ? { highCutHz: p.hz } : {}),
          ...(p.on !== undefined ? { highCut: p.on } : {}),
          ...(p.slope !== undefined ? { highCutSlope: p.slope } : {}),
        },
  );
}

/** Any other part of a channel (gate, compressor, trim…). */
export function setChannel(id: string, patch: Partial<Omit<Channel, 'id'>>): void {
  if (live(id)) useMixerStore.getState().update(id, patch);
}

/** The channel as it is now, for handlers (null: gone). */
export const channelNow = (id: string): Channel | null =>
  useMixerStore.getState().channels.find((c) => c.id === id) ?? null;

/** A CSS colour (hex or rgb) with an alpha, for the canvas. */
export function withAlpha(colour: string, a: number): string {
  const c = colour.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(c)?.[1];
  if (hex) {
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(c);
  return rgb ? `rgba(${rgb[1]},${rgb[2]},${rgb[3]},${a})` : `rgba(76,141,255,${a})`;
}
