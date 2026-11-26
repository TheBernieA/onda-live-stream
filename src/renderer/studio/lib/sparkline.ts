/**
 * An SVG path for a small line graph of recent values, in a w×h box. The newest value is at the
 * right; with fewer samples than `slots`, the line starts part-way across. `max` sets the top
 * (default: the largest value, at least 1), so a quiet graph doesn't exaggerate noise.
 */
export function sparkPath(
  values: readonly number[],
  w: number,
  h: number,
  slots: number,
  max?: number,
): string {
  if (values.length === 0) return '';
  const top = max ?? Math.max(1, ...values);
  const step = w / Math.max(1, slots - 1);
  const start = w - step * (values.length - 1);
  return values
    .map((v, i) => {
      const x = start + i * step;
      const y = h - (Math.min(Math.max(v, 0), top) / top) * h;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}
