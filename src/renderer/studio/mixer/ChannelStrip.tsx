import {
  Headphones,
  Mic,
  Monitor,
  Disc3,
  SlidersHorizontal,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { formatDb } from '../audio/levels';
import { BUS_INFO, BUSES, type Channel, type InputKind } from '../audio/mixerModel';
import { cn } from '../lib/cn';
import { useMixerStore } from '../state/mixer';
import { Fader } from './Fader';
import { Meter, SILENT } from './Meter';

const KIND_ICON: Record<InputKind, LucideIcon> = {
  mic: Mic,
  desktop: Monitor,
  media: Disc3,
  guest: UserRound,
};

/** The fader, meter and level readout every strip shares. */
function StripBody({
  label,
  db,
  muted,
  onChange,
}: {
  label: string;
  db: number | null;
  muted: boolean;
  onChange: (db: number | null) => void;
}) {
  return (
    <>
      <div
        className={cn(
          'text-center font-mono text-[11px] tabular-nums',
          muted ? 'text-live' : 'text-ink-2',
        )}
      >
        {formatDb(db ?? -Infinity)}
      </div>
      <div className="flex min-h-16 flex-1 justify-center gap-2.5 pl-3">
        <Fader label={label} db={db} onChange={onChange} />
        <Meter left={SILENT} right={SILENT} />
      </div>
    </>
  );
}

function ToggleChip({
  on,
  onClick,
  tone,
  label,
  children,
  className,
}: {
  on: boolean;
  onClick: () => void;
  tone: 'live' | 'solo' | 'accent';
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const active = {
    live: 'bg-live text-white shadow-[0_0_12px_-2px_var(--color-live)]',
    solo: 'bg-solo text-black shadow-[0_0_12px_-2px_var(--color-solo)]',
    accent: 'bg-accent/90 text-white',
  }[tone];
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      data-tip={label}
      data-tip-side="top"
      onClick={onClick}
      className={cn(
        'h-6 flex-1 rounded-md text-[10.5px] font-bold tracking-wide transition',
        on ? active : 'bg-white/[0.06] text-ink-3 hover:bg-white/10 hover:text-ink',
        className,
      )}
    >
      {children}
    </button>
  );
}

const FX: { key: 'eq' | 'comp' | 'gate'; short: string; name: string }[] = [
  { key: 'eq', short: 'EQ', name: 'Equaliser' },
  { key: 'comp', short: 'CMP', name: 'Compressor' },
  { key: 'gate', short: 'GT', name: 'Noise gate' },
];

export function ChannelStrip({ ch }: { ch: Channel }) {
  const update = useMixerStore((s) => s.update);
  const edit = useMixerStore((s) => s.edit);
  const editing = useMixerStore((s) => s.editing === ch.id);
  const Icon = KIND_ICON[ch.kind];

  return (
    <div
      className={cn(
        'surface-raised flex w-[108px] shrink-0 flex-col gap-1.5 rounded-xl p-1.5 transition',
        editing && 'ring-1 ring-accent/70',
      )}
    >
      <div className="flex items-center gap-1.5 pl-1">
        <Icon size={13} className="shrink-0 text-ink-2" />
        <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold" title={ch.name}>
          {ch.name}
        </span>
        <button
          type="button"
          aria-label={`Processing for ${ch.name}`}
          data-tip="Processing"
          onClick={() => edit(editing ? null : ch.id)}
          className={cn(
            'grid size-5 place-items-center rounded-md transition',
            editing ? 'bg-accent text-white' : 'text-ink-3 hover:bg-white/10 hover:text-ink',
          )}
        >
          <SlidersHorizontal size={12} />
        </button>
      </div>
      <div className="flex gap-1">
        {FX.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={ch[f.key].on}
            aria-label={f.name}
            data-tip={f.name}
            onClick={() => update(ch.id, { [f.key]: { ...ch[f.key], on: !ch[f.key].on } })}
            className={cn(
              'h-[18px] flex-1 rounded-[5px] font-mono text-[9px] font-bold transition',
              ch[f.key].on
                ? 'bg-accent/20 text-accent'
                : 'bg-white/[0.04] text-ink-3 hover:text-ink-2',
            )}
          >
            {f.short}
          </button>
        ))}
      </div>
      <StripBody
        label={`${ch.name} level`}
        db={ch.volumeDb}
        muted={ch.muted}
        onChange={(volumeDb) => update(ch.id, { volumeDb })}
      />
      <div className="flex gap-1">
        <ToggleChip
          on={ch.muted}
          tone="live"
          label="Mute"
          onClick={() => update(ch.id, { muted: !ch.muted })}
        >
          M
        </ToggleChip>
        <ToggleChip
          on={ch.solo}
          tone="solo"
          label="Solo (listen alone)"
          onClick={() => update(ch.id, { solo: !ch.solo })}
        >
          <Headphones size={11} className="mx-auto" />
        </ToggleChip>
      </div>
      <div className="flex gap-1">
        {BUSES.map((b) => (
          <ToggleChip
            key={b}
            on={ch.buses[b]}
            tone="accent"
            label={`${BUS_INFO[b].name}: ${BUS_INFO[b].hint}`}
            onClick={() => update(ch.id, { buses: { ...ch.buses, [b]: !ch.buses[b] } })}
            className="h-5 text-[9.5px]"
          >
            {BUS_INFO[b].short}
          </ToggleChip>
        ))}
      </div>
    </div>
  );
}

export function MasterStrip() {
  const master = useMixerStore((s) => s.master);
  const updateMaster = useMixerStore((s) => s.updateMaster);
  return (
    <div className="surface-raised relative flex w-[108px] shrink-0 flex-col gap-1.5 overflow-hidden rounded-xl p-1.5">
      <span className="accent-gradient pointer-events-none absolute inset-x-0 top-0 h-px opacity-80" />
      <span className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-linear-to-b from-accent/12 to-transparent" />
      <div className="relative pl-1 text-[11px] font-bold tracking-[0.12em] text-ink">MASTER</div>
      <button
        type="button"
        aria-pressed={master.limiter.on}
        data-tip={`Limiter: nothing louder than ${master.limiter.ceilingDb} dB`}
        onClick={() => updateMaster({ limiter: { ...master.limiter, on: !master.limiter.on } })}
        className={cn(
          'h-[18px] rounded-[5px] font-mono text-[9px] font-bold transition',
          master.limiter.on ? 'bg-accent/20 text-accent' : 'bg-white/[0.04] text-ink-3',
        )}
      >
        LIMIT {master.limiter.ceilingDb} dB
      </button>
      <StripBody
        label="Master level"
        db={master.volumeDb}
        muted={master.muted}
        onChange={(volumeDb) => updateMaster({ volumeDb })}
      />
      <ToggleChip
        on={master.muted}
        tone="live"
        label="Mute the stream"
        onClick={() => updateMaster({ muted: !master.muted })}
      >
        MUTE
      </ToggleChip>
      <div className="h-5 text-center text-[10px] leading-5 text-ink-3">Stream · Rec</div>
    </div>
  );
}
