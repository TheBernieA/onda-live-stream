import { dbToFader } from '../audio/levels';

/** Meter colours by level: green, then amber from -12 dB, red from -3 dB. */
const GRADIENT = `linear-gradient(to top, var(--color-ok) 0%, var(--color-ok) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-3) * 100}%, var(--color-live) ${dbToFader(-3) * 100}%)`;

/**
 * A stereo peak meter on the fader's scale. Levels come from the sound engine (roadmap step 4);
 * until then it shows no signal.
 */
export function Meter({ left, right }: { left: number; right: number }) {
  return (
    <div className="flex h-full gap-[2px] py-2" aria-hidden>
      {[left, right].map((db, i) => (
        <div
          key={i}
          className="relative h-full w-[5px] overflow-hidden rounded-[2px] bg-white/[0.04] [mask-image:repeating-linear-gradient(to_top,#000_0_2px,transparent_2px_3px)]"
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: GRADIENT,
              clipPath: `inset(${(1 - dbToFader(db)) * 100}% 0 0 0)`,
            }}
          />
        </div>
      ))}
    </div>
  );
}

/** No signal yet: the sound engine feeds real levels. */
export const SILENT = -Infinity;
