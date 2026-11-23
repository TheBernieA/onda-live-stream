import { dbToFader } from '../audio/levels';

/** Meter colours by level: green, then amber from -12 dB, red from -3 dB (fader scale). */
const GRADIENT = `linear-gradient(to right, var(--color-ok) 0%, var(--color-ok) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-3) * 100}%, var(--color-live) ${dbToFader(-3) * 100}%)`;

/**
 * A stereo peak meter, left over right, as LED segments on the fader's scale. Levels come from
 * the sound engine (roadmap step 4); until then it shows no signal.
 */
export function StereoMeter({ left, right }: { left: number; right: number }) {
  return (
    <div className="flex h-full flex-col gap-px" aria-hidden>
      {[left, right].map((db, i) => (
        <div
          key={i}
          className="relative flex-1 overflow-hidden bg-white/[0.06] [mask-image:repeating-linear-gradient(to_right,#000_0_3px,transparent_3px_4px)]"
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: GRADIENT,
              clipPath: `inset(0 ${(1 - dbToFader(db)) * 100}% 0 0)`,
            }}
          />
        </div>
      ))}
    </div>
  );
}

/** No signal yet: the sound engine feeds real levels. */
export const SILENT = -Infinity;
