import type { Channel } from '../../audio/mixerModel';
import { formatPan } from '../../audio/levels';
import { SwitchRow } from '../../components/Field';
import { clamp } from '../../lib/math';
import { setChannel } from './eqEdit';
import { Knob } from './Knob';

const signed = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} dB`;

/** The channel's input: trim, sync delay, pan, and the computer's noise suppression. */
export function InputView({ ch }: { ch: Channel }) {
  const off = ch.locked;
  const set = (patch: Partial<Omit<Channel, 'id'>>): void => setChannel(ch.id, patch);
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start gap-3 overflow-y-auto">
      <section className="surface-raised flex flex-col gap-4 rounded-xl p-3">
        <h3 className="text-[12px] font-semibold text-ink">Level, timing and position</h3>
        <div className="flex flex-wrap items-start justify-around gap-4">
          <Knob
            label="Trim"
            pos={(ch.trimDb + 20) / 40}
            onPos={(p) => set({ trimDb: Math.round(clamp(p * 40 - 20, -20, 20) * 2) / 2 })}
            onReset={() => set({ trimDb: 0 })}
            text={signed(ch.trimDb)}
            bipolar
            disabled={off}
            step={1 / 80}
            size={54}
          />
          <Knob
            label="Sync delay"
            pos={ch.delayMs / 1000}
            onPos={(p) => set({ delayMs: Math.round(clamp(p, 0, 1) * 100) * 10 })}
            onReset={() => set({ delayMs: 0 })}
            text={`${ch.delayMs} ms`}
            disabled={off}
            step={1 / 100}
            size={54}
          />
          <Knob
            label="Pan"
            pos={(ch.pan + 1) / 2}
            onPos={(p) => set({ pan: Math.round(clamp(p * 2 - 1, -1, 1) * 20) / 20 })}
            onReset={() => set({ pan: 0 })}
            text={formatPan(ch.pan)}
            bipolar
            disabled={off}
            step={1 / 40}
            size={54}
          />
        </div>
        <p className="text-[11px] leading-snug text-ink-3">
          Trim brings a quiet or hot source to a working level before everything else. Sync delay
          holds the sound back to line it up with a slower camera.
        </p>
      </section>
      {(ch.kind === 'mic' || ch.kind === 'guest') && (
        <section className="surface-raised flex flex-col gap-2 rounded-xl p-3">
          <SwitchRow
            label="Noise suppression"
            hint="The computer’s own: fans and hiss. Off keeps the sound untouched."
            checked={ch.denoise}
            onChange={(denoise) => set({ denoise })}
          />
        </section>
      )}
    </div>
  );
}
