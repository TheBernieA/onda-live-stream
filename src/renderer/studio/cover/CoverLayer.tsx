import { useEffect, useState } from 'react';
import { BackgroundView } from '../backgrounds/BackgroundView';
import { useCoverStore } from '../state/cover';
import { countdownText } from './cover';
import { useFade } from './useFade';

/** The cover over Live: the chosen picture, its words and countdown, fading in and out. */
export function CoverLayer() {
  const on = useCoverStore((s) => s.on);
  const fadeMs = useCoverStore((s) => s.fadeMs);
  const { mounted, visible } = useFade(on, fadeMs);
  if (!mounted) return null;
  return (
    <div
      aria-label={on ? 'Covered' : undefined}
      className="absolute inset-0 [container-type:size]"
      style={{ opacity: visible ? 1 : 0, transition: `opacity ${fadeMs}ms ease` }}
    >
      <CoverPicture />
    </div>
  );
}

/** The picture and its words, filling its box (also the cover settings' preview). */
export function CoverPicture() {
  const image = useCoverStore((s) => s.image);
  const title = useCoverStore((s) => s.title);
  const subtitle = useCoverStore((s) => s.subtitle);
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#0b0b10] [container-type:size]">
      <BackgroundView bg={image} fallback={null} />
      {(title || subtitle) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-[2cqh] bg-black/25 px-[8cqw] text-center text-white">
          {title && (
            <div className="text-[9cqh] leading-tight font-bold tracking-tight [text-shadow:0_2px_24px_rgb(0_0_0/0.45)]">
              {title}
            </div>
          )}
          {subtitle && (
            <div className="text-[4cqh] text-white/85 [text-shadow:0_1px_12px_rgb(0_0_0/0.5)]">
              {subtitle}
            </div>
          )}
          <Countdown />
        </div>
      )}
      {!title && !subtitle && (
        <div className="absolute inset-x-0 bottom-[8cqh] flex justify-center text-white">
          <Countdown />
        </div>
      )}
    </div>
  );
}

/** "Back in 4:05", ticking once a second while there's a countdown. */
function Countdown() {
  const endsAt = useCoverStore((s) => s.endsAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endsAt]);
  if (endsAt === null) return null;
  return (
    <div className="mt-[1cqh] rounded-full bg-black/35 px-[2.5cqh] py-[0.8cqh] font-mono text-[4cqh] tabular-nums backdrop-blur-sm">
      Back in {countdownText(endsAt, now)}
    </div>
  );
}
