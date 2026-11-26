import { useMemo } from 'react';
import type { Processing } from '../../../../engine/audio/processingSchema';
import { processingForChannel } from '../../audio/channelProcessing';
import { eqStages } from '../../audio/eqFilters';
import { newChannel } from '../../audio/mixerModel';
import { curve, dbToY } from './eqGeometry';

const POINTS = 64;
const RANGE = 18;
const BASE = newChannel('x', 'x', 'mic');

/** A small picture of processing's EQ curve (a preset, what the desk has). */
export function ProcessingCurve({
  processing,
  width = 112,
  height = 40,
}: {
  processing: Processing;
  width?: number;
  height?: number;
}) {
  const path = useMemo(() => {
    const eq = processingForChannel(BASE, processing).patch.eq ?? BASE.eq;
    const s = eqStages(eq);
    return curve([...s.hpf, ...s.lpf, ...s.bands], POINTS)
      .map((db, i) => {
        const x = (i / (POINTS - 1)) * width;
        const y = dbToY(Math.max(-RANGE, Math.min(RANGE, db)), RANGE) * height;
        return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join('');
  }, [processing, width, height]);
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className="shrink-0 rounded bg-[#0e0e10] ring-1 ring-line ring-inset"
    >
      <line x1={0} x2={width} y1={height / 2} y2={height / 2} stroke="rgba(255,255,255,0.12)" />
      <path
        d={path}
        fill="none"
        stroke={processing.eqOn ? 'var(--color-accent)' : 'var(--color-ink-3)'}
        strokeWidth={1.75}
      />
    </svg>
  );
}
