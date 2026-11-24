import type { ReactNode } from 'react';
import {
  Disc3,
  Headphones,
  Mic,
  Monitor,
  SlidersHorizontal,
  UserRound,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react';
import { formatDb } from '../audio/levels';
import { BUS_INFO, BUSES, type Channel, type InputKind } from '../audio/mixerModel';
import { cn } from '../lib/cn';
import { useMixerStore } from '../state/mixer';
import { Fader } from './Fader';

const KIND_ICON: Record<InputKind, LucideIcon> = {
  mic: Mic,
  desktop: Monitor,
  media: Disc3,
  guest: UserRound,
};

const FX: { key: 'eq' | 'comp' | 'gate'; short: string; name: string }[] = [
  { key: 'eq', short: 'EQ', name: 'Equaliser' },
  { key: 'comp', short: 'CMP', name: 'Compressor' },
  { key: 'gate', short: 'GT', name: 'Noise gate' },
];

/** One input as a row: name and level, then mute, solo, fader over meter, and buses. */
export function ChannelRow({ ch }: { ch: Channel }) {
  const update = useMixerStore((s) => s.update);
  const edit = useMixerStore((s) => s.edit);
  const Icon = KIND_ICON[ch.kind];
  return (
    // A container: in a narrow mixer the quick effect toggles step aside (they're also in
    // the processing popup), so the fader and buses always fit.
    <div className="surface-raised @container flex flex-col gap-1.5 rounded-xl px-2.5 py-2">
      <div className="flex items-center gap-2">
        <Icon size={13} className="shrink-0 text-ink-3" />
        <span className="min-w-0 truncate text-[12.5px] font-medium">{ch.name}</span>
        <span
          className={cn(
            'shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums',
            ch.muted ? 'text-live' : 'text-ink-3',
          )}
        >
          {formatDb(ch.volumeDb ?? -Infinity)} dB
        </span>
        <span className="flex-1" />
        <div className="hidden shrink-0 gap-1 @[340px]:flex">
          {FX.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={ch[f.key].on}
              aria-label={f.name}
              data-tip={f.name}
              data-tip-side="top"
              onClick={() => update(ch.id, { [f.key]: { ...ch[f.key], on: !ch[f.key].on } })}
              className={cn(
                'h-[18px] rounded-[5px] px-1.5 font-mono text-[9px] font-bold transition',
                ch[f.key].on
                  ? 'bg-white/[0.14] text-ink'
                  : 'bg-white/[0.04] text-ink-3 hover:text-ink-2',
              )}
            >
              {f.short}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label={`Processing for ${ch.name}`}
          data-tip="Processing"
          data-tip-side="top"
          onClick={() => edit(ch.id)}
          className="grid size-6 shrink-0 place-items-center rounded-md text-ink-3 transition hover:bg-white/10 hover:text-ink"
        >
          <SlidersHorizontal size={13} />
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <Toggle
          on={ch.muted}
          tone="live"
          label={ch.muted ? 'Unmute' : 'Mute'}
          onClick={() => update(ch.id, { muted: !ch.muted })}
        >
          {ch.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </Toggle>
        <Toggle
          on={ch.solo}
          tone="solo"
          label="Solo: only soloed channels in your headphones (the stream is unchanged)"
          onClick={() => update(ch.id, { solo: !ch.solo })}
        >
          <Headphones size={13} />
        </Toggle>
        <Fader
          label={`${ch.name} level`}
          db={ch.volumeDb}
          meter={ch.id}
          onChange={(volumeDb) => update(ch.id, { volumeDb })}
        />
        <div className="flex shrink-0 gap-0.5">
          {BUSES.map((b) => (
            <Toggle
              key={b}
              on={ch.buses[b]}
              tone="bus"
              label={`${BUS_INFO[b].name} (${ch.buses[b] ? 'on' : 'off'}): ${BUS_INFO[b].hint}`}
              onClick={() => update(ch.id, { buses: { ...ch.buses, [b]: !ch.buses[b] } })}
              small
            >
              {BUS_INFO[b].short}
            </Toggle>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The stream bus: what viewers and the recording hear, with its limiter. */
export function MasterRow() {
  const master = useMixerStore((s) => s.master);
  const updateMaster = useMixerStore((s) => s.updateMaster);
  const listening = useMixerStore((s) => s.listening);
  const setListening = useMixerStore((s) => s.setListening);
  return (
    <div className="@container relative flex flex-col gap-1.5 overflow-hidden rounded-xl border border-line-strong bg-raised px-2.5 py-2 shadow-(--edge)">
      <div className="flex items-center gap-2">
        <span className="text-[12.5px] font-semibold">Master</span>
        <span
          className={cn(
            'shrink-0 font-mono text-[11px] whitespace-nowrap tabular-nums',
            master.muted ? 'text-live' : 'text-ink-3',
          )}
        >
          {formatDb(master.volumeDb ?? -Infinity)} dB
        </span>
        <span className="hidden truncate text-[11px] text-ink-3 @[360px]:inline">
          · stream and recording
        </span>
        <span className="flex-1" />
        <button
          type="button"
          aria-pressed={master.limiter.on}
          data-tip={`Nothing louder than ${master.limiter.ceilingDb} dB`}
          data-tip-side="top"
          onClick={() => updateMaster({ limiter: { ...master.limiter, on: !master.limiter.on } })}
          className={cn(
            'h-[18px] rounded-[5px] px-1.5 font-mono text-[9px] font-bold transition',
            master.limiter.on ? 'bg-white/[0.14] text-ink' : 'bg-white/[0.04] text-ink-3',
          )}
        >
          LIMIT {master.limiter.ceilingDb} dB
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <Toggle
          on={master.muted}
          tone="live"
          label={master.muted ? 'Unmute the stream' : 'Mute the stream'}
          onClick={() => updateMaster({ muted: !master.muted })}
        >
          {master.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </Toggle>
        <Toggle
          on={listening}
          tone="solo"
          label={
            listening
              ? 'Stop listening'
              : 'Listen on your headphones (bus A, or the soloed channels). Use headphones: speakers feed back.'
          }
          onClick={() => setListening(!listening)}
        >
          <Headphones size={13} />
        </Toggle>
        <Fader
          label="Master level"
          db={master.volumeDb}
          meter="master"
          onChange={(volumeDb) => updateMaster({ volumeDb })}
        />
      </div>
    </div>
  );
}

function Toggle({
  on,
  tone,
  label,
  onClick,
  small,
  children,
}: {
  on: boolean;
  /** 'bus': a routing key with an LED, green when sending, red when not. */
  tone: 'live' | 'solo' | 'bus';
  label: string;
  onClick: () => void;
  small?: boolean;
  children: ReactNode;
}) {
  const active = {
    live: 'bg-live text-white',
    solo: 'bg-solo text-black',
    bus: 'bg-ok/20 text-ok ring-1 ring-ok/45 ring-inset',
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
        'relative grid shrink-0 place-items-center rounded-md font-bold transition',
        small ? 'h-6 w-6 pt-0.5 text-[9.5px]' : 'size-6',
        on ? active : 'bg-white/[0.05] text-ink-3 hover:bg-white/10 hover:text-ink',
      )}
    >
      {tone === 'bus' && (
        // The LED: green while this input goes to the bus, red while it doesn't.
        <span
          aria-hidden
          className={cn(
            'absolute top-[3px] left-1/2 size-[3px] -translate-x-1/2 rounded-full',
            on ? 'bg-ok' : 'bg-live',
          )}
        />
      )}
      {children}
    </button>
  );
}
