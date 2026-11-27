import { clamp } from '../../lib/math';
import {
  CUT_SLOPES,
  EQ_BAND_TYPES,
  type Channel,
  type CutSlope,
  type EqBandType,
} from '../../audio/mixerModel';
import { Segmented } from '../../components/Segmented';
import { Switch } from '../../components/Switch';
import { cn } from '../../lib/cn';
import {
  BAND_RANGE,
  formatGain,
  formatHz,
  GRAPH_DB,
  HPF_RANGE,
  LPF_RANGE,
  NODE_IDS,
  nodeActive,
  nodeColour,
  nodePoint,
  Q_RANGE,
  roundHz,
  type NodeId,
} from './eqGeometry';
import { setBand, setCut } from './eqEdit';
import { Knob } from './Knob';

/** A log-scale knob position for a value in a range, and back. */
const logPos = (v: number, lo: number, hi: number): number => Math.log(v / lo) / Math.log(hi / lo);
const logVal = (p: number, lo: number, hi: number): number => lo * Math.pow(hi / lo, p);

/** Where each band sits by default (double-click a frequency knob). */
const DEFAULT_HZ = [100, 250, 800, 2500, 6000, 10_000];

const SHORT: Record<EqBandType, string> = {
  bell: 'Bell',
  lowShelf: 'Lo',
  highShelf: 'Hi',
  notch: 'Notch',
};

/** The eight nodes as small chips: pick one to edit, see at a glance which are working. */
function NodeChips({
  c,
  node,
  onSelect,
  compact = false,
}: {
  c: Channel;
  node: NodeId;
  onSelect: (n: NodeId) => void;
  /** One row of marks only (docked). */
  compact?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={'EQ bands'}
      className={`grid gap-1 ${compact ? 'grid-cols-8' : 'grid-cols-4'}`}
    >
      {NODE_IDS.map((id) => {
        const active = nodeActive(c.eq, id);
        const selected = id === node;
        const colour = nodeColour(id);
        const p = nodePoint(c.eq, id);
        const name = id === 'hpf' ? 'Low cut' : id === 'lpf' ? 'High cut' : `Band ${id + 1}`;
        return (
          <button
            type="button"
            key={String(id)}
            role="tab"
            aria-selected={selected}
            aria-label={name}
            data-tip={`${name} · ${formatHz(p.hz)}`}
            onClick={() => onSelect(id)}
            className={`flex h-[30px] ${compact ? 'w-[36px] justify-center' : 'w-[74px]'} items-center gap-1.5 rounded-md px-1.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${selected ? 'bg-press' : 'bg-raised hover:bg-hover'}`}
            style={selected ? { boxShadow: `inset 0 0 0 1px ${colour}` } : undefined}
          >
            <span
              className="flex size-4 shrink-0 items-center justify-center rounded-full"
              style={
                active
                  ? { background: colour, color: '#16161a' }
                  : { boxShadow: `inset 0 0 0 1.5px ${colour}`, color: colour }
              }
            >
              <span className="text-[10px] font-bold">
                {id === 'hpf' ? 'L' : id === 'lpf' ? 'H' : id + 1}
              </span>
            </span>
            {!compact && (
              <span
                className={cn(
                  'min-w-0 flex-1 text-left font-mono text-[10px] tabular-nums',
                  active ? 'text-ink' : 'text-ink-3',
                )}
              >
                {formatHz(p.hz).replace(' ', '')}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The selected band's or cut's own controls: on/off, shape, and its knobs. */
function NodeControls({
  c,
  node,
  compact = false,
}: {
  c: Channel;
  node: NodeId;
  compact?: boolean;
}) {
  const knob = compact ? 40 : 46;
  const row = `flex min-w-0 items-center ${compact ? 'flex-wrap gap-x-3 gap-y-2' : 'gap-4'}`;
  const off = c.locked;
  const colour = nodeColour(node);

  if (node === 'hpf' || node === 'lpf') {
    const isLow = node === 'hpf';
    const on = isLow ? c.eq.lowCut : c.eq.highCut;
    const hz = isLow ? c.eq.lowCutHz : c.eq.highCutHz;
    const slope = isLow ? c.eq.lowCutSlope : c.eq.highCutSlope;
    const [lo, hi] = isLow ? HPF_RANGE : LPF_RANGE;
    const name = isLow ? 'Low cut' : 'High cut';
    return (
      <div className={row}>
        <div
          className={`flex shrink-0 gap-1.5 ${compact ? 'w-full flex-row items-center justify-between' : 'min-w-[120px] flex-col'}`}
        >
          <div className="flex items-center gap-2">
            <Switch
              label={`${name} on`}
              checked={on}
              disabled={off}
              onChange={(v) => setCut(c.id, node, { on: v })}
            />
            <span className="truncate text-[12px] font-semibold text-ink">{name}</span>
          </div>
          {!compact && (
            <span className="text-[11px] leading-snug text-ink-3">
              {isLow
                ? 'Takes out rumble, handling noise and stage thumps below it.'
                : 'Takes out hiss and harshness above it.'}
            </span>
          )}
        </div>
        <Knob
          label={'Freq'}
          pos={logPos(hz, lo, hi)}
          onPos={(p) => setCut(c.id, node, { hz: roundHz(logVal(p, lo, hi)), on: true })}
          onReset={() => setCut(c.id, node, { hz: isLow ? 80 : 16_000 })}
          text={formatHz(hz)}
          colour={colour}
          disabled={off}
          step={0.01}
          size={knob}
        />
        <div className="flex flex-col items-center gap-1">
          <span className="text-[10px] font-semibold tracking-wide text-ink-3 uppercase">
            Slope
          </span>
          <Segmented<CutSlope>
            label={`${name} slope (dB per octave)`}
            value={slope}
            options={CUT_SLOPES.map((s) => ({ value: s, label: `${s}` }))}
            onChange={(slope) => setCut(c.id, node, { slope })}
          />
          <span className="text-[10px] text-ink-3">dB/oct</span>
        </div>
      </div>
    );
  }

  const b = c.eq.bands[node];
  if (!b) return null;
  const name = `Band ${node + 1}`;
  const shelf = b.type === 'lowShelf' || b.type === 'highShelf';
  const notch = b.type === 'notch';
  return (
    <div className={row}>
      <div
        className={`flex shrink-0 gap-1.5 ${compact ? 'w-full flex-row items-center justify-between' : 'min-w-[120px] flex-col'}`}
      >
        <div className="flex items-center gap-2">
          <Switch
            label={`${name} on`}
            checked={b.on}
            disabled={off}
            onChange={(on) => setBand(c.id, node, { on })}
          />
          <span className="truncate text-[12px] font-semibold text-ink">{name}</span>
        </div>
        <Segmented<EqBandType>
          label={`${name} shape`}
          value={b.type}
          options={EQ_BAND_TYPES.map((ty) => ({
            value: ty,
            label: SHORT[ty],
          }))}
          onChange={(type) => setBand(c.id, node, { type })}
        />
      </div>
      <Knob
        label={'Freq'}
        pos={logPos(b.hz, BAND_RANGE[0], BAND_RANGE[1])}
        onPos={(p) => setBand(c.id, node, { hz: roundHz(logVal(p, BAND_RANGE[0], BAND_RANGE[1])) })}
        onReset={() => setBand(c.id, node, { hz: DEFAULT_HZ[node] ?? 1000 })}
        text={formatHz(b.hz)}
        colour={colour}
        disabled={off}
        step={1 / 120}
        size={knob}
      />
      <Knob
        label={'Gain'}
        pos={(b.db + GRAPH_DB) / (2 * GRAPH_DB)}
        onPos={(p) =>
          setBand(c.id, node, {
            db: Math.round(clamp(p * 2 * GRAPH_DB - GRAPH_DB, -GRAPH_DB, GRAPH_DB) * 2) / 2,
          })
        }
        onReset={() => setBand(c.id, node, { db: 0 })}
        text={notch ? '—' : formatGain(b.db)}
        bipolar
        colour={colour}
        disabled={off || notch}
        step={1 / 72}
        size={knob}
      />
      <Knob
        label={'Q'}
        pos={logPos(b.q, Q_RANGE[0], Q_RANGE[1])}
        onPos={(p) =>
          setBand(c.id, node, { q: Math.round(logVal(p, Q_RANGE[0], Q_RANGE[1]) * 100) / 100 })
        }
        onReset={() => setBand(c.id, node, { q: 1 })}
        text={shelf ? '—' : b.q.toFixed(2)}
        colour={colour}
        disabled={off || shelf}
        step={1 / 100}
        size={knob}
      />
    </div>
  );
}

/** Under the graph: the node chips and the selected node's controls. */
export function EqBands({
  c,
  node,
  onSelect,
  compact = false,
}: {
  c: Channel;
  node: NodeId;
  onSelect: (n: NodeId) => void;
  /** Docked (little height): a column beside the graph instead of a row under it. */
  compact?: boolean;
}) {
  if (compact)
    return (
      <div className="flex w-[324px] shrink-0 flex-col gap-2.5 overflow-y-auto">
        <NodeChips c={c} node={node} onSelect={onSelect} compact />
        <span className="h-px w-full shrink-0 bg-line-strong" />
        <NodeControls c={c} node={node} compact />
      </div>
    );
  return (
    <div className="flex min-w-0 items-center gap-4 overflow-x-auto">
      <NodeChips c={c} node={node} onSelect={onSelect} />
      <span className="h-14 w-px shrink-0 bg-line-strong" />
      <NodeControls c={c} node={node} />
    </div>
  );
}
