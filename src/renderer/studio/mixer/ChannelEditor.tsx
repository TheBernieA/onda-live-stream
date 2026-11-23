import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { formatPan } from '../audio/levels';
import type { Channel } from '../audio/mixerModel';
import { IconButton } from '../components/Button';
import { Slider } from '../components/Slider';
import { Switch } from '../components/Switch';
import { useMixerStore } from '../state/mixer';

const dB = (v: number): string => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const ms = (v: number): string => `${Math.round(v)} ms`;

function Section({
  title,
  on,
  onToggle,
  children,
}: {
  title: string;
  on?: boolean;
  onToggle?: (on: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <section className="border-b border-line px-3 py-3 last:border-b-0">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold tracking-wider text-ink-2 uppercase">{title}</h3>
        {onToggle && <Switch size="sm" checked={on ?? false} label={title} onChange={onToggle} />}
      </div>
      {children && (
        <div
          className={
            on === false
              ? 'pointer-events-none flex flex-col gap-3 opacity-40'
              : 'flex flex-col gap-3'
          }
        >
          {children}
        </div>
      )}
    </section>
  );
}

/** Everything about one input: trim, pan, sync, and its processing chain in signal order. */
export function ChannelEditor({ ch }: { ch: Channel }) {
  const update = useMixerStore((s) => s.update);
  const edit = useMixerStore((s) => s.edit);
  const set = (patch: Partial<Omit<Channel, 'id'>>): void => update(ch.id, patch);

  return (
    <aside className="animate-pop absolute inset-y-2 right-2 z-10 flex w-[min(18rem,calc(100%-1rem))] flex-col overflow-hidden rounded-xl border border-line-strong bg-[#15151d]/95 shadow-(--shadow-float) backdrop-blur-xl">
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-line pr-1 pl-3">
        <span className="truncate text-xs font-semibold">{ch.name} · processing</span>
        <IconButton icon={X} label="Close" size="sm" onClick={() => edit(null)} />
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        <Section title="Input">
          <Slider
            label="Trim"
            value={ch.trimDb}
            min={-20}
            max={20}
            step={0.5}
            format={dB}
            onChange={(trimDb) => set({ trimDb })}
          />
          <Slider
            label="Pan"
            value={ch.pan}
            min={-1}
            max={1}
            step={0.05}
            format={formatPan}
            onChange={(pan) => set({ pan })}
          />
          <Slider
            label="Sync delay"
            value={ch.delayMs}
            min={0}
            max={1000}
            step={10}
            format={ms}
            onChange={(delayMs) => set({ delayMs })}
          />
        </Section>
        <Section
          title="Noise gate"
          on={ch.gate.on}
          onToggle={(on) => set({ gate: { ...ch.gate, on } })}
        >
          <Slider
            label="Threshold"
            value={ch.gate.thresholdDb}
            min={-80}
            max={0}
            format={dB}
            onChange={(thresholdDb) => set({ gate: { ...ch.gate, thresholdDb } })}
          />
        </Section>
        <Section
          title="Noise suppression"
          on={ch.denoise}
          onToggle={(denoise) => set({ denoise })}
        />
        <Section title="Equaliser" on={ch.eq.on} onToggle={(on) => set({ eq: { ...ch.eq, on } })}>
          <div className="flex items-center justify-between text-xs text-ink-2">
            Low cut (80 Hz)
            <Switch
              size="sm"
              checked={ch.eq.lowCut}
              label="Low cut"
              onChange={(lowCut) => set({ eq: { ...ch.eq, lowCut } })}
            />
          </div>
          <Slider
            label="Low"
            value={ch.eq.low}
            min={-12}
            max={12}
            step={0.5}
            format={dB}
            onChange={(low) => set({ eq: { ...ch.eq, low } })}
          />
          <Slider
            label="Mid"
            value={ch.eq.mid}
            min={-12}
            max={12}
            step={0.5}
            format={dB}
            onChange={(mid) => set({ eq: { ...ch.eq, mid } })}
          />
          <Slider
            label="High"
            value={ch.eq.high}
            min={-12}
            max={12}
            step={0.5}
            format={dB}
            onChange={(high) => set({ eq: { ...ch.eq, high } })}
          />
        </Section>
        <Section
          title="Compressor"
          on={ch.comp.on}
          onToggle={(on) => set({ comp: { ...ch.comp, on } })}
        >
          <Slider
            label="Threshold"
            value={ch.comp.thresholdDb}
            min={-60}
            max={0}
            format={dB}
            onChange={(thresholdDb) => set({ comp: { ...ch.comp, thresholdDb } })}
          />
          <Slider
            label="Ratio"
            value={ch.comp.ratio}
            min={1}
            max={20}
            step={0.5}
            format={(v) => `${v}:1`}
            onChange={(ratio) => set({ comp: { ...ch.comp, ratio } })}
          />
          <Slider
            label="Attack"
            value={ch.comp.attackMs}
            min={0.1}
            max={200}
            step={0.1}
            format={ms}
            onChange={(attackMs) => set({ comp: { ...ch.comp, attackMs } })}
          />
          <Slider
            label="Release"
            value={ch.comp.releaseMs}
            min={10}
            max={2000}
            step={10}
            format={ms}
            onChange={(releaseMs) => set({ comp: { ...ch.comp, releaseMs } })}
          />
          <Slider
            label="Make-up gain"
            value={ch.comp.makeupDb}
            min={0}
            max={24}
            step={0.5}
            format={dB}
            onChange={(makeupDb) => set({ comp: { ...ch.comp, makeupDb } })}
          />
        </Section>
      </div>
    </aside>
  );
}
