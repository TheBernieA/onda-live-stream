import { useEffect, useRef } from 'react';
import { dbToFader, formatDb } from '../audio/levels';
import { decayed, peakDb } from '../audio/meterBallistics';
import { rawInput } from '../lib/devices';
import { usePrefsStore } from '../state/prefs';

/** One audio context for every live meter on the page. */
let shared: AudioContext | null = null;
const context = (): AudioContext => (shared ??= new AudioContext());

const GRADIENT = `linear-gradient(to right, var(--color-ok) 0%, var(--color-ok) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-12) * 100}%, var(--color-warn) ${dbToFader(-3) * 100}%, var(--color-live) ${dbToFader(-3) * 100}%)`;

/**
 * A live level meter for an input device, with the meter settings (peak type, decay) applied.
 * It draws straight to the DOM each frame, so React doesn't re-render 60 times a second.
 */
export function LevelMeter({ deviceId, label }: { deviceId: string; label: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let frame = 0;
    let stopped = false;
    const ctx = context();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    const buf = new Float32Array(analyser.fftSize);
    let shown = -Infinity;
    let last = performance.now();
    let lastText = 0;

    const draw = (now: number): void => {
      analyser.getFloatTimeDomainData(buf);
      const { peak, decay } = usePrefsStore.getState().meters;
      shown = decayed(shown, peakDb(buf, peak), (now - last) / 1000, decay);
      last = now;
      if (bar.current) bar.current.style.clipPath = `inset(0 ${(1 - dbToFader(shown)) * 100}% 0 0)`;
      if (readout.current && now - lastText > 120) {
        readout.current.textContent = formatDb(shown < -60 ? -Infinity : shown);
        lastText = now;
      }
      frame = requestAnimationFrame(draw);
    };

    navigator.mediaDevices.getUserMedia(rawInput(deviceId)).then(
      (s) => {
        if (stopped) {
          for (const t of s.getTracks()) t.stop();
          return;
        }
        stream = s;
        source = ctx.createMediaStreamSource(s);
        source.connect(analyser);
        void ctx.resume();
        frame = requestAnimationFrame(draw);
      },
      () => {
        if (readout.current) readout.current.textContent = 'No signal';
      },
    );
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      source?.disconnect();
      for (const t of stream?.getTracks() ?? []) t.stop();
    };
  }, [deviceId]);

  return (
    <div className="flex w-44 items-center gap-2" role="meter" aria-label={`${label} level`}>
      <div className="relative h-2 flex-1 overflow-hidden rounded-[2px] bg-white/[0.05] [mask-image:repeating-linear-gradient(to_right,#000_0_3px,transparent_3px_4px)]">
        <div
          ref={bar}
          className="absolute inset-0"
          style={{ backgroundImage: GRADIENT, clipPath: 'inset(0 100% 0 0)' }}
        />
      </div>
      <span
        ref={readout}
        className="w-16 shrink-0 text-right font-mono text-[10.5px] whitespace-nowrap text-ink-3 tabular-nums"
      >
        -∞
      </span>
    </div>
  );
}
