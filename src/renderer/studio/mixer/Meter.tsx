import { useEffect, useRef } from 'react';
import { dbToFader } from '../audio/levels';
import { decayed, peakDb } from '../audio/meterBallistics';
import { studioMeter } from '../lib/studioMix';
import { usePrefsStore } from '../state/prefs';

/** Meter colours by level: green, then amber from -12 dB, red from -3 dB (fader scale). */
const GRADIENT = `linear-gradient(to right, var(--color-ok) 0%, var(--color-ok) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-3) * 100}%, var(--color-live) ${dbToFader(-3) * 100}%)`;

const clip = (db: number): string => `inset(0 ${(1 - dbToFader(db)) * 100}% 0 0)`;

/**
 * A stereo peak meter, left over right, as LED segments on the fader's scale, reading the
 * studio's mix (`tap`: a channel id, or 'master'). It draws straight to the DOM each frame (no
 * React renders), with the meter decay and peak type from Settings › Audio.
 */
export function StereoMeter({ tap }: { tap: string }) {
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const shown = [-Infinity, -Infinity];
    const buf = new Float32Array(1024);
    const draw = (now: number): void => {
      const meter = studioMeter(tap);
      const { peak, decay } = usePrefsStore.getState().meters;
      const dt = (now - last) / 1000;
      last = now;
      const sides = [
        { a: meter?.left, el: left.current },
        { a: meter?.right, el: right.current },
      ];
      sides.forEach(({ a, el }, i) => {
        let p = -Infinity;
        if (a) {
          a.getFloatTimeDomainData(buf);
          p = peakDb(buf, peak);
        }
        const next = decayed(shown[i] ?? -Infinity, p, dt, decay);
        shown[i] = next;
        if (el) el.style.clipPath = clip(next);
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [tap]);

  return (
    <div className="flex h-full flex-col gap-px" aria-hidden>
      <Bar ref={left} />
      <Bar ref={right} />
    </div>
  );
}

function Bar({ ref }: { ref: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div className="relative flex-1 overflow-hidden bg-white/[0.06] [mask-image:repeating-linear-gradient(to_right,#000_0_3px,transparent_3px_4px)]">
      <div
        ref={ref}
        className="absolute inset-0"
        style={{ backgroundImage: GRADIENT, clipPath: clip(-Infinity) }}
      />
    </div>
  );
}
