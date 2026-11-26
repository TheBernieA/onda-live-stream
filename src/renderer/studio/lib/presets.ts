import type { FitNote } from '../../../engine/audio/processing';
import {
  MAX_PRESETS,
  type PresetScope,
  type Processing,
  type ProcessingPreset,
} from '../../../engine/audio/processingSchema';
import { channelProcessing, processingForChannel } from '../audio/channelProcessing';
import type { Channel } from '../audio/mixerModel';
import { useMixerStore } from '../state/mixer';
import { usePresetsStore } from '../state/presets';
import { useUiStore } from '../state/ui';

/**
 * Processing presets: saved from a channel, applied to any channel (or sent to the desk), saved
 * on this computer, and moved between computers as files (Onda's or Lampstand's, or a text EQ
 * from Equalizer APO / REW). Presets hold device-neutral processing, so one fits a channel and a
 * desk alike. Deleting one is in state/deletions.ts.
 */

const notify = (title: string, body?: string, tone: 'info' | 'error' = 'info'): void =>
  useUiStore.getState().notify({ title, ...(body ? { body } : {}), tone });

const presetsNow = (): ProcessingPreset[] => usePresetsStore.getState().presets;

/** A name not already taken ("Pulpit", "Pulpit 2"…). */
export function freeName(name: string, taken: readonly string[]): string {
  const base = name.trim().slice(0, 55) || 'Preset';
  const used = new Set(taken.map((n) => n.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!used.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/** Save processing as a new preset (null: the list is full). */
export function savePreset(
  name: string,
  scope: PresetScope,
  processing: Processing,
  source?: string,
): ProcessingPreset | null {
  const all = presetsNow();
  if (all.length >= MAX_PRESETS) {
    notify(`You have ${MAX_PRESETS} presets`, 'Delete some to save more.', 'error');
    return null;
  }
  const preset: ProcessingPreset = {
    id: crypto.randomUUID(),
    name: freeName(
      name,
      all.map((p) => p.name),
    ),
    scope,
    processing:
      scope === 'eq' ? { eqOn: processing.eqOn, filters: processing.filters } : processing,
    ...(source ? { source: source.slice(0, 80) } : {}),
  };
  usePresetsStore.getState().setPresets([...all, preset]);
  return preset;
}

export const saveChannelPreset = (ch: Channel, name: string, scope: PresetScope) =>
  savePreset(name, scope, channelProcessing(ch, scope));

export function renamePreset(id: string, name: string): void {
  const all = presetsNow();
  const others = all.filter((p) => p.id !== id).map((p) => p.name);
  usePresetsStore
    .getState()
    .setPresets(all.map((p) => (p.id === id ? { ...p, name: freeName(name, others) } : p)));
}

/** Apply processing to a channel (as it is now); returns what had to change to fit. */
export function applyPreset(channelId: string, processing: Processing): FitNote[] {
  const mixer = useMixerStore.getState();
  const ch = mixer.channels.find((c) => c.id === channelId);
  if (!ch || ch.locked) return [];
  const { patch, notes } = processingForChannel(ch, processing);
  mixer.update(channelId, patch);
  return notes;
}

export async function exportPresets(
  presets: ProcessingPreset[],
  name = 'Onda presets',
): Promise<void> {
  const done = await window.onda.presets.export(presets, name);
  if (done)
    notify(
      presets.length === 1 ? 'Preset saved to a file' : `${presets.length} presets saved to a file`,
    );
}

/** Import a presets file (added, kept apart by name) or a text EQ (an EQ preset named after it). */
export async function importPresets(): Promise<void> {
  const r = await window.onda.presets.import();
  if (!r || r.kind === 'none') return;
  if (r.kind === 'unreadable') {
    notify(
      'Couldn’t import that',
      `${r.file} isn’t a presets file or a text EQ Onda can read.`,
      'error',
    );
    return;
  }
  const all = presetsNow();
  if (r.kind === 'presets') {
    const taken = all.map((p) => p.name);
    const added = r.presets.slice(0, Math.max(0, MAX_PRESETS - all.length)).map((p) => {
      const name = freeName(p.name, taken);
      taken.push(name);
      return { ...p, id: crypto.randomUUID(), name };
    });
    usePresetsStore.getState().setPresets([...all, ...added]);
    const left = r.presets.length - added.length;
    notify(
      `${added.length} presets added`,
      left ? `${left} didn’t fit (${MAX_PRESETS} at most).` : undefined,
    );
    return;
  }
  const saved = savePreset(r.file.replace(/\.[a-z0-9]+$/i, ''), 'eq', r.eq.processing, r.file);
  if (!saved) return;
  const extra = [
    r.eq.skipped.length ? `${r.eq.skipped.length} lines couldn’t be used.` : '',
    r.eq.preampDb
      ? `Its preamp (${r.eq.preampDb} dB) isn’t part of a preset: set the trim if you need it.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  notify(`“${saved.name}” added as an EQ preset`, extra || undefined);
}

const hz = (v: number): string =>
  v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`;
const KIND: Record<string, string> = {
  bell: 'bell',
  lowShelf: 'low shelf',
  highShelf: 'high shelf',
  notch: 'notch',
  lowCut: 'low cut',
  highCut: 'high cut',
};
const COMP: Record<string, string> = {
  ratio: 'ratio',
  thresholdDb: 'threshold',
  attackMs: 'attack',
  releaseMs: 'release',
  makeupDb: 'make-up',
};

/** A fit note in words (a preset applied to a channel, or sent to the desk). */
export function noteText(n: FitNote): string {
  switch (n.code) {
    case 'bandDropped':
      return `A ${n.db.toFixed(1)} dB band at ${hz(n.hz)} doesn’t fit (too few bands): left out.`;
    case 'kindChanged':
      return `The ${KIND[n.from] ?? n.from} at ${hz(n.hz)} became a ${KIND[n.to] ?? n.to}.`;
    case 'clamped':
      return n.what === 'hz'
        ? `The band at ${hz(n.hz)} was moved into range.`
        : n.what === 'db'
          ? `The band at ${hz(n.hz)} was boosted or cut less (out of range).`
          : `The band at ${hz(n.hz)} has a different width (out of range).`;
    case 'cutDropped':
      return `There’s no ${KIND[n.which]}: left out.`;
    case 'cutAsBand':
      return `The ${KIND[n.which]} uses one of the EQ bands.`;
    case 'slopeChanged':
      return `The ${KIND[n.which]} is ${n.to} dB/oct instead of ${n.from}.`;
    case 'gateDropped':
      return 'There’s no gate: left out.';
    case 'compDropped':
      return 'There’s no compressor: left out.';
    case 'compChanged':
      return `The compressor’s ${COMP[n.what] ?? n.what} was set to the nearest it has.`;
  }
}
