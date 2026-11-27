import { peakDb as sampleDb } from '../../audio/meterBallistics';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Channel } from '../../audio/mixerModel';
import { Switch } from '../../components/Switch';
import { cn } from '../../lib/cn';
import { studioMeter, studioStrip } from '../../lib/studioMix';
import { clamp } from '../../lib/math';
import { setChannel } from './eqEdit';
import { Knob } from './Knob';

const lin = (v: number, lo: number, hi: number): number => (v - lo) / (hi - lo);
const fromLin = (p: number, lo: number, hi: number, step: number): number =>
  Math.round((lo + clamp(p, 0, 1) * (hi - lo)) / step) * step;
const logPos = (v: number, lo: number, hi: number): number => Math.log(v / lo) / Math.log(hi / lo);
const fromLog = (p: number, lo: number, hi: number): number =>
  lo * Math.pow(hi / lo, clamp(p, 0, 1));
const signed = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} dB`;
const ms = (v: number): string => (v < 10 ? `${v.toFixed(1)} ms` : `${Math.round(v)} ms`);

/** Something drawn on every animation frame (meters), with nothing through React. */
function useFrame(draw: () => void): void {
  const latest = useRef(draw);
  useEffect(() => {
    latest.current = draw;
  });
  useEffect(() => {
    let raf = 0;
    const tick = (): void => {
      latest.current();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
}

const buf = new Float32Array(1024);
/** A channel's peak level now, in dBFS (−90 when silent or not sounding in the studio). */
function peakDb(id: string): number {
  const tap = studioMeter(id);
  if (!tap) return -90;
  let db = -90;
  for (const a of [tap.left, tap.right]) {
    a.getFloatTimeDomainData(buf);
    db = Math.max(db, sampleDb(buf, 'sample'));
  }
  return db;
}

function Card({
  title,
  on,
  onToggle,
  disabled,
  children,
  className,
}: {
  title: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  disabled: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn('surface-raised flex min-w-0 flex-col gap-3 rounded-xl p-3', className)}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold text-ink">{title}</h3>
        <Switch size="sm" label={title} checked={on} disabled={disabled} onChange={onToggle} />
      </div>
      <div className={cn('flex min-h-0 flex-col gap-3', !on && 'opacity-45')}>{children}</div>
    </section>
  );
}

/** The channel's level against the gate's threshold: the gate opens when the bar crosses it. */
function GateBar({ ch }: { ch: Channel }) {
  const bar = useRef<HTMLSpanElement>(null);
  useFrame(() => {
    const db = peakDb(ch.id);
    const el = bar.current;
    if (!el) return;
    el.style.width = `${clamp((db + 80) / 80, 0, 1) * 100}%`;
    el.style.background = db >= ch.gate.thresholdDb ? 'var(--color-ok)' : 'var(--color-press)';
  });
  return (
    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-bg ring-1 ring-line ring-inset">
      <span ref={bar} className="absolute inset-y-0 left-0" />
      <span
        className="absolute -inset-y-0.5 w-0.5 bg-accent"
        style={{ left: `${clamp((ch.gate.thresholdDb + 80) / 80, 0, 1) * 100}%` }}
      />
    </div>
  );
}

/** Output for an input level (dB) through the compressor: a 6 dB soft knee. */
export function compOut(x: number, threshold: number, ratio: number, knee = 6): number {
  const over = x - threshold;
  if (2 * over < -knee) return x;
  if (2 * Math.abs(over) <= knee)
    return x + ((1 / ratio - 1) * (over + knee / 2) ** 2) / (2 * knee);
  return threshold + over / ratio;
}

/** The compressor's transfer curve: input level across, output level up, with make-up. */
function TransferCurve({ ch }: { ch: Channel }) {
  const S = 150;
  const LO = -60;
  const at = (db: number): number => ((db - LO) / -LO) * S;
  const pts: string[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = LO + i;
    const y = clamp(compOut(x, ch.comp.thresholdDb, ch.comp.ratio) + ch.comp.makeupDb, LO, 6);
    pts.push(`${i ? 'L' : 'M'}${at(x).toFixed(1)},${(S - at(y)).toFixed(1)}`);
  }
  const tx = at(ch.comp.thresholdDb);
  return (
    <svg
      width={S}
      height={S}
      viewBox={`0 0 ${S} ${S}`}
      aria-hidden
      className="shrink-0 rounded-md bg-[#0e0e10] ring-1 ring-line-strong ring-inset"
    >
      {[-48, -36, -24, -12].map((d) => (
        <g key={d}>
          <line x1={at(d)} x2={at(d)} y1={0} y2={S} stroke="rgba(255,255,255,0.05)" />
          <line x1={0} x2={S} y1={S - at(d)} y2={S - at(d)} stroke="rgba(255,255,255,0.05)" />
        </g>
      ))}
      <line x1={0} y1={S} x2={S} y2={0} stroke="rgba(255,255,255,0.14)" strokeDasharray="3 3" />
      <line x1={tx} x2={tx} y1={0} y2={S} stroke="var(--color-accent)" strokeOpacity={0.5} />
      <path d={pts.join('')} fill="none" stroke="var(--color-accent)" strokeWidth={2.25} />
    </svg>
  );
}

/** Gain reduction, growing down from the top (to −20 dB), with its reading. */
export function GrMeter({ id, height = 150 }: { id: string; height?: number }) {
  const bar = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useFrame(() => {
    const v = studioStrip(id)?.reduction ?? 0;
    if (bar.current) bar.current.style.height = `${clamp(-v / 20, 0, 1) * 100}%`;
    if (text.current) text.current.textContent = v > -0.1 ? '0' : v.toFixed(1).replace('-', '−');
  });
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className="relative w-2.5 overflow-hidden rounded-sm bg-bg ring-1 ring-line ring-inset"
        style={{ height }}
      >
        <span ref={bar} className="absolute inset-x-0 top-0 bg-warn" />
      </div>
      {/* A fixed width: "0" to "−20.0" mustn't resize the column (it moved the whole card). */}
      <span ref={text} className="w-9 text-center font-mono text-[10px] text-ink-2 tabular-nums" />
      <span className="text-[10px] font-semibold tracking-wide text-ink-3 uppercase">GR</span>
    </div>
  );
}

/** The channel's dynamics: gate and compressor, each a card. */
export function DynamicsView({ ch }: { ch: Channel }) {
  const off = ch.locked;
  const gate = (patch: Partial<Channel['gate']>): void =>
    setChannel(ch.id, { gate: { ...ch.gate, ...patch } });
  const comp = (patch: Partial<Channel['comp']>): void =>
    setChannel(ch.id, { comp: { ...ch.comp, ...patch } });
  return (
    <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[220px_minmax(420px,1fr)] items-start gap-3 overflow-auto">
      <Card title="Noise gate" on={ch.gate.on} disabled={off} onToggle={(on) => gate({ on })}>
        <p className="text-[11px] leading-snug text-ink-3">
          Closes the mic between words. The bar is the channel’s level: green when it opens.
        </p>
        <GateBar ch={ch} />
        <div className="flex justify-center">
          <Knob
            label="Threshold"
            pos={lin(ch.gate.thresholdDb, -80, 0)}
            onPos={(p) => gate({ thresholdDb: fromLin(p, -80, 0, 1) })}
            onReset={() => gate({ thresholdDb: -50 })}
            text={signed(ch.gate.thresholdDb)}
            disabled={off}
            step={1 / 80}
            size={52}
          />
        </div>
      </Card>
      <Card title="Compressor" on={ch.comp.on} disabled={off} onToggle={(on) => comp({ on })}>
        <div className="flex flex-wrap gap-4">
          <TransferCurve ch={ch} />
          <div className="grid min-w-0 flex-1 grid-cols-3 content-start justify-items-center gap-x-1 gap-y-3">
            <Knob
              label="Threshold"
              pos={lin(ch.comp.thresholdDb, -60, 0)}
              onPos={(p) => comp({ thresholdDb: fromLin(p, -60, 0, 1) })}
              onReset={() => comp({ thresholdDb: -18 })}
              text={signed(ch.comp.thresholdDb)}
              disabled={off}
              step={1 / 60}
            />
            <Knob
              label="Ratio"
              pos={logPos(ch.comp.ratio, 1, 20)}
              onPos={(p) => comp({ ratio: Math.round(fromLog(p, 1, 20) * 10) / 10 })}
              onReset={() => comp({ ratio: 3 })}
              text={`${ch.comp.ratio.toFixed(1).replace(/\.0$/, '')}:1`}
              disabled={off}
            />
            <Knob
              label="Make-up"
              pos={lin(ch.comp.makeupDb, 0, 24)}
              onPos={(p) => comp({ makeupDb: fromLin(p, 0, 24, 0.5) })}
              onReset={() => comp({ makeupDb: 0 })}
              text={signed(ch.comp.makeupDb)}
              disabled={off}
              step={1 / 48}
            />
            <Knob
              label="Attack"
              pos={logPos(ch.comp.attackMs, 0.5, 100)}
              onPos={(p) => comp({ attackMs: Math.round(fromLog(p, 0.5, 100) * 10) / 10 })}
              onReset={() => comp({ attackMs: 5 })}
              text={ms(ch.comp.attackMs)}
              disabled={off}
            />
            <Knob
              label="Release"
              pos={logPos(ch.comp.releaseMs, 10, 2000)}
              onPos={(p) => comp({ releaseMs: Math.round(fromLog(p, 10, 2000)) })}
              onReset={() => comp({ releaseMs: 120 })}
              text={ms(ch.comp.releaseMs)}
              disabled={off}
            />
          </div>
          <GrMeter id={ch.id} />
        </div>
      </Card>
    </div>
  );
}
