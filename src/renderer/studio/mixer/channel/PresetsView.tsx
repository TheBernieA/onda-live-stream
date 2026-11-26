import { useState } from 'react';
import { Download, Pencil, Plus, Send, Trash2, Upload } from 'lucide-react';
import type { FitNote } from '../../../../engine/audio/processing';
import {
  PRESET_SCOPES,
  type PresetScope,
  type ProcessingPreset,
} from '../../../../engine/audio/processingSchema';
import type { Channel } from '../../audio/mixerModel';
import { Button, IconButton } from '../../components/Button';
import { TextInput } from '../../components/Field';
import { Segmented } from '../../components/Segmented';
import { sendToDesk } from '../../lib/desk';
import {
  applyPreset,
  exportPresets,
  importPresets,
  noteText,
  renamePreset,
  saveChannelPreset,
} from '../../lib/presets';
import { deletePreset } from '../../state/deletions';
import { useDeskStore } from '../../state/desk';
import { usePresetsStore } from '../../state/presets';
import { ProcessingCurve } from './ProcessingCurve';

export const SCOPE_NAME: Record<PresetScope, string> = { all: 'Whole channel', eq: 'EQ only' };
const SCOPE_HELP: Record<PresetScope, string> = {
  all: 'EQ, low and high cut, gate and compressor.',
  eq: 'The EQ with the low and high cut; the gate and compressor stay as they are wherever it’s applied.',
};

/** What happened when a preset was applied, shown until the next one. */
function Notes({ notes, onClose }: { notes: FitNote[]; onClose: () => void }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-warn/10 px-3 py-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-ink">
          Not everything went over exactly:
        </span>
        <Button size="sm" variant="ghost" onClick={onClose}>
          OK
        </Button>
      </div>
      {notes.map((n, i) => (
        <span key={i} className="text-[11px] leading-snug text-ink-2">
          • {noteText(n)}
        </span>
      ))}
    </div>
  );
}

function PresetRow({
  ch,
  preset,
  onApplied,
}: {
  ch: Channel;
  preset: ProcessingPreset;
  onApplied: (notes: FitNote[]) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const deskReady = useDeskStore((s) => s.enabled && !!s.host);
  const deskChannel = ch.deskChannel;
  return (
    <li className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-hover">
      <ProcessingCurve processing={preset.processing} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {renaming ? (
          <TextInput
            autoFocus
            aria-label="Preset name"
            defaultValue={preset.name}
            maxLength={60}
            onBlur={(e) => {
              if (e.currentTarget.value.trim()) renamePreset(preset.id, e.currentTarget.value);
              setRenaming(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setRenaming(false);
            }}
            className="h-7"
          />
        ) : (
          <span className="truncate text-[12px] font-semibold text-ink">{preset.name}</span>
        )}
        <span className="truncate text-[10px] text-ink-3">
          {SCOPE_NAME[preset.scope]}
          {preset.source ? ` · ${preset.source}` : ''}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-0.5 opacity-70 group-hover:opacity-100">
        <Button
          size="sm"
          variant="secondary"
          disabled={ch.locked}
          onClick={() => onApplied(applyPreset(ch.id, preset.processing))}
        >
          Apply
        </Button>
        {deskReady && deskChannel && (
          <IconButton
            icon={Send}
            size="sm"
            label={`Send to desk channel ${deskChannel}`}
            onClick={() => void sendToDesk(deskChannel, preset.processing, preset.name)}
          />
        )}
        <IconButton icon={Pencil} size="sm" label="Rename" onClick={() => setRenaming(true)} />
        <IconButton
          icon={Download}
          size="sm"
          label={`Save “${preset.name}” to a file`}
          onClick={() => void exportPresets([preset], preset.name)}
        />
        <IconButton
          icon={Trash2}
          size="sm"
          tone="danger"
          label={`Delete “${preset.name}”`}
          onClick={() => void deletePreset(preset.id)}
        />
      </div>
    </li>
  );
}

/**
 * Presets (channel window): save this channel's processing (all of it, or the EQ alone), apply
 * the creator's presets to it, and move presets between computers as files (Onda's or
 * Lampstand's, or a text EQ from Equalizer APO / REW).
 */
export function PresetsView({ ch }: { ch: Channel }) {
  const presets = usePresetsStore((s) => s.presets);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<PresetScope>('all');
  const [notes, setNotes] = useState<FitNote[]>([]);
  const save = (): void => {
    if (saveChannelPreset(ch, name || ch.name, scope)) setName('');
  };
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,300px)_minmax(0,1fr)] gap-3 overflow-hidden">
      <section className="surface-raised flex flex-col gap-2.5 self-start rounded-xl p-3">
        <h3 className="text-[12px] font-semibold text-ink">Save this channel</h3>
        <TextInput
          aria-label="Preset name"
          placeholder={ch.name}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') save();
          }}
        />
        <Segmented<PresetScope>
          label="What the preset holds"
          value={scope}
          onChange={setScope}
          options={PRESET_SCOPES.map((s) => ({ value: s, label: SCOPE_NAME[s] }))}
        />
        <p className="text-[11px] leading-snug text-ink-3">{SCOPE_HELP[scope]}</p>
        <Button variant="primary" icon={Plus} onClick={save}>
          Save preset
        </Button>
      </section>
      <section className="surface-raised flex min-h-0 flex-col gap-2 rounded-xl p-3">
        <div className="flex items-center gap-2">
          <h3 className="flex-1 text-[12px] font-semibold text-ink">
            My presets · {presets.length}
          </h3>
          <Button size="sm" variant="secondary" icon={Upload} onClick={() => void importPresets()}>
            Import…
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={Download}
            disabled={!presets.length}
            onClick={() => void exportPresets(presets)}
          >
            Export all…
          </Button>
        </div>
        {notes.length > 0 && <Notes notes={notes} onClose={() => setNotes([])} />}
        {presets.length === 0 ? (
          <p className="py-6 text-center text-[12px] leading-snug text-ink-3">
            No presets yet. Save this channel, or import presets or an EQ file (Equalizer APO, REW).
          </p>
        ) : (
          <ul className="flex min-h-0 flex-col overflow-y-auto">
            {presets.map((p) => (
              <PresetRow key={p.id} ch={ch} preset={p} onApplied={setNotes} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
