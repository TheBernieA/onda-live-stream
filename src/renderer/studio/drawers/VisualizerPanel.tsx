import { useState } from 'react';
import {
  AudioLines,
  AudioWaveform,
  ChartNoAxesColumn,
  Circle,
  Eye,
  EyeOff,
  Trash,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { IconButton } from '../components/Button';
import { Dropdown } from '../components/Dropdown';
import { SectionLabel } from '../components/SectionLabel';
import { Slider } from '../components/Slider';
import { Swatches } from '../components/Swatches';
import { cn } from '../lib/cn';
import { PlaceButtons } from '../scenes/PlaceButtons';
import type { VisualizerSceneItem } from '../scenes/sceneItems';
import type { StageTarget } from '../scenes/sceneModel';
import { usePlaceItem } from '../scenes/usePlaceItem';
import { removeSceneItem } from '../state/deletions';
import { useMixerStore } from '../state/mixer';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { VisualizerView } from '../visualizer/VisualizerView';
import {
  MASTER,
  VIS_ASPECT,
  VIS_HINT,
  VIS_LABEL,
  VIS_STYLES,
  type VisStyle,
  type VisualizerLook,
} from '../visualizer/visualizer';
import { DrawerFrame } from './Drawer';

const STYLE_ICON: Record<VisStyle, LucideIcon> = {
  bars: ChartNoAxesColumn,
  mirror: AudioLines,
  wave: AudioWaveform,
  circle: Circle,
};

/** '' is white. */
const COLOURS = ['', '#38bdf8', '#34d399', '#f5b942', '#ff3358', '#a78bfa'];

const DEFAULT_LOOK: VisualizerLook = {
  source: MASTER,
  style: 'bars',
  color: '',
  bars: 48,
  sensitivity: 1.4,
};

/** Where each style goes when added: bars along the bottom, a ring in a corner. */
function placementFor(style: VisStyle): VisualizerSceneItem['placement'] {
  return style === 'circle'
    ? { anchor: 'bottom-right', x: 0, y: 0, size: 0.22, margin: 0.03 }
    : { anchor: 'bottom', x: 0, y: 0, size: 0.6, margin: 0.03 };
}

/**
 * The audio visualizer's properties (Sources › Add source › Audio visualizer, or Edit on one):
 * a new one is set up here with a live preview, then put on Preview or Live; a selected one is
 * changed in place.
 */
export function VisualizerPanel() {
  const selected = useUiStore((s) => s.selected);
  const item = useStudioStore((s) => {
    const it = selected
      ? s.items[selected.sceneId]?.find((i) => i.id === selected.itemId)
      : undefined;
    return it?.type === 'visualizer' ? it : undefined;
  });
  if (item && selected) return <EditExisting item={item} sceneId={selected.sceneId} />;
  return <NewVisualizer />;
}

function NewVisualizer() {
  const [look, setLook] = useState<VisualizerLook>(DEFAULT_LOOK);
  const place = usePlaceItem();
  const add = (to: StageTarget): void =>
    place(to, () => ({
      ...look,
      id: crypto.randomUUID(),
      type: 'visualizer',
      placement: placementFor(look.style),
      visible: true,
    }));
  return (
    <DrawerFrame
      title="Audio visualizer"
      footer={
        <div className="border-t border-line p-3">
          <PlaceButtons onPlace={add} />
        </div>
      }
    >
      <Editor look={look} set={(p) => setLook((l) => ({ ...l, ...p }))} />
    </DrawerFrame>
  );
}

function EditExisting({ item, sceneId }: { item: VisualizerSceneItem; sceneId: string }) {
  const update = useStudioStore((s) => s.updateItem);
  return (
    <DrawerFrame
      title="Audio visualizer"
      actions={
        <>
          <IconButton
            size="sm"
            icon={item.visible ? Eye : EyeOff}
            active={!item.visible}
            label={item.visible ? 'Hide' : 'Show'}
            onClick={() => update(sceneId, item.id, { visible: !item.visible })}
          />
          <IconButton
            size="sm"
            icon={Trash}
            tone="danger"
            label="Remove from the scene"
            onClick={() => void removeSceneItem(sceneId, item.id)}
          />
        </>
      }
      footer={
        <div className="border-t border-line px-3 py-2.5 text-[11px] text-ink-3">
          Changes show as you make them. Drag it on the picture to move it; pull its corner to
          resize.
        </div>
      }
    >
      <Editor
        look={item}
        set={(p) => {
          // A ring and a row want different boxes: changing between them starts it fresh.
          const style = p.style;
          const reshaped =
            style !== undefined && (style === 'circle') !== (item.style === 'circle');
          update(sceneId, item.id, reshaped ? { ...p, placement: placementFor(style) } : p);
        }}
        preview={false}
      />
    </DrawerFrame>
  );
}

function Editor({
  look,
  set,
  preview = true,
}: {
  look: VisualizerLook;
  set: (patch: Partial<VisualizerLook>) => void;
  /** Show a preview (a new one; one on the picture is its own preview). */
  preview?: boolean;
}) {
  const channels = useMixerStore((s) => s.channels);
  const sources = [
    { value: MASTER, label: 'Master', hint: 'Everything the stream hears' },
    ...channels.map((c) => ({ value: c.id, label: c.name, hint: KIND_HINT[c.kind] })),
  ];
  // A channel that left the mixer: say so rather than show an id.
  if (!sources.some((s) => s.value === look.source))
    sources.push({ value: look.source, label: 'Removed input', hint: 'Pick another' });

  return (
    <div className="flex flex-col gap-5 p-4">
      {preview && (
        <div
          className="grid place-items-center overflow-hidden rounded-xl border border-line bg-black"
          style={{ aspectRatio: '16 / 7' }}
        >
          <div
            style={{
              width: look.style === 'circle' ? '40%' : '86%',
              aspectRatio: `1 / ${VIS_ASPECT[look.style]}`,
            }}
          >
            <VisualizerView item={look} />
          </div>
        </div>
      )}
      <section className="flex flex-col gap-2">
        <SectionLabel>Style</SectionLabel>
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Style">
          {VIS_STYLES.map((s) => {
            const Icon = STYLE_ICON[s];
            const on = look.style === s;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={on}
                data-tip={VIS_HINT[s]}
                onClick={() => set({ style: s })}
                className={cn(
                  'flex items-center gap-2 rounded-[10px] border px-2.5 py-2 text-left text-[12.5px] transition',
                  on
                    ? 'border-accent bg-accent/10 text-ink'
                    : 'border-line text-ink-2 hover:border-line-strong hover:text-ink',
                )}
              >
                <Icon size={15} className={on ? 'text-accent' : 'text-ink-3'} />
                {VIS_LABEL[s]}
              </button>
            );
          })}
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <SectionLabel>Follows</SectionLabel>
        <Dropdown
          label="Follows"
          value={look.source}
          options={sources}
          onChange={(source) => set({ source })}
          className="w-full"
        />
      </section>
      <section className="flex flex-col gap-2">
        <SectionLabel>Colour</SectionLabel>
        <Swatches
          value={look.color}
          options={COLOURS}
          fallback="#ffffff"
          emptyLabel="White"
          onChange={(color) => set({ color })}
        />
      </section>
      <section className="flex flex-col gap-3">
        {look.style !== 'wave' && (
          <Slider
            label="Bars"
            value={look.bars}
            min={8}
            max={96}
            step={4}
            onChange={(bars) => set({ bars })}
          />
        )}
        <Slider
          label="Sensitivity"
          value={look.sensitivity}
          min={0.5}
          max={4}
          step={0.1}
          format={(v) => `${v.toFixed(1)}×`}
          onChange={(sensitivity) => set({ sensitivity })}
        />
      </section>
    </div>
  );
}

const KIND_HINT: Record<string, string> = {
  mic: 'Microphone',
  desktop: 'Desktop audio',
  media: 'Videos and music',
};
