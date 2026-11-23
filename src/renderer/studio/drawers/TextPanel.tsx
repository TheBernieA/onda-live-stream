import { useState } from 'react';
import { ArrowLeft, Eye, Radio, Type } from 'lucide-react';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { TextInput } from '../components/Field';
import { Slider } from '../components/Slider';
import { cn } from '../lib/cn';
import type { SceneItem, TextSceneItem } from '../scenes/sceneItems';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import { TextGraphic } from '../text/TextGraphic';
import { TEMPLATES, TEXT_TEMPLATES, type TextTemplateId } from '../text/templates';
import { DrawerFrame } from './Drawer';

const NO_ITEMS: SceneItem[] = [];
const SWATCHES = ['', '#ff3358', '#f5b942', '#34d399', '#38bdf8', '#ffffff', '#111114'];

type Fields = Pick<TextSceneItem, 'template' | 'title' | 'subtitle' | 'accent' | 'speed'>;

const fromTemplate = (template: TextTemplateId): Fields => ({
  template,
  title: TEMPLATES[template].defaults.title,
  subtitle: TEMPLATES[template].defaults.subtitle,
  accent: '',
  speed: 1,
});

/** Text: templates (lower thirds, tickers, titles), and the text in the scene, editable. */
export function TextPanel() {
  const selected = useUiStore((s) => s.selected);
  const selectedText = useStudioStore((s) => {
    const it = selected
      ? s.items[selected.sceneId]?.find((i) => i.id === selected.itemId)
      : undefined;
    return it?.type === 'text' ? it : undefined;
  });
  const [draft, setDraft] = useState<Fields | null>(null);

  return (
    <DrawerFrame title="Text">
      {selectedText && selected ? (
        <EditExisting item={selectedText} sceneId={selected.sceneId} />
      ) : draft ? (
        <EditDraft draft={draft} onChange={setDraft} onDone={() => setDraft(null)} />
      ) : (
        <Gallery onPick={(t) => setDraft(fromTemplate(t))} />
      )}
    </DrawerFrame>
  );
}

function Gallery({ onPick }: { onPick: (t: TextTemplateId) => void }) {
  return (
    <div className="flex flex-col gap-4 p-3">
      <section>
        <h3 className="mb-2 px-0.5 text-[10.5px] font-semibold tracking-[0.1em] text-ink-3 uppercase">
          Templates
        </h3>
        <ul className="flex flex-col gap-2">
          {TEXT_TEMPLATES.map((t) => (
            <li key={t}>
              <button
                type="button"
                onClick={() => onPick(t)}
                className="surface-raised group w-full overflow-hidden rounded-xl text-left transition hover:border-line-strong"
              >
                <Preview fields={fromTemplate(t)} />
                <div className="px-3 py-2">
                  <div className="text-[12.5px] font-semibold">{TEMPLATES[t].name}</div>
                  <div className="text-[11px] text-ink-3">{TEMPLATES[t].blurb}</div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <InScene />
      <section className="flex flex-col gap-1.5 text-[11.5px] text-ink-3">
        <div className="flex items-center gap-2">
          <Badge>Soon</Badge> Animated entrances and exits
        </div>
        <div className="flex items-center gap-2">
          <Badge>Soon</Badge> Your own fonts and saved styles
        </div>
      </section>
    </div>
  );
}

/** A template drawn on a small piece of "picture", as it will look. */
function Preview({ fields }: { fields: Fields }) {
  const t = TEMPLATES[fields.template];
  return (
    <div className="relative aspect-[16/6] overflow-hidden bg-[radial-gradient(90%_120%_at_20%_0%,color-mix(in_oklab,var(--accent)_30%,transparent),transparent_60%),#0b0c10]">
      <div
        className={cn(
          'absolute',
          t.placement.anchor === 'center'
            ? 'inset-x-[10%] top-1/2 -translate-y-1/2'
            : t.placement.size >= 1
              ? 'inset-x-0'
              : 'left-[5%]',
          t.placement.anchor?.startsWith('bottom') && 'bottom-[10%]',
          t.placement.anchor === 'top' && 'top-[10%]',
        )}
        style={{
          width: t.placement.size >= 1 ? '100%' : `${Math.min(90, t.placement.size * 140)}%`,
          aspectRatio: `${1 / t.aspect}`,
        }}
      >
        <TextGraphic item={fields} />
      </div>
    </div>
  );
}

function Fields({ fields, set }: { fields: Fields; set: (patch: Partial<Fields>) => void }) {
  const t = TEMPLATES[fields.template];
  return (
    <div className="flex flex-col gap-3.5">
      <Preview fields={fields} />
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-ink-2">
          {t.marquee ? 'Scrolling text' : 'Title'}
        </span>
        <TextInput
          value={fields.title}
          maxLength={300}
          onChange={(e) => set({ title: e.target.value })}
          className="w-full"
        />
      </label>
      {t.subtitle && (
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-ink-2">
            {fields.template === 'ticker' ? 'Label' : 'Second line'}
          </span>
          <TextInput
            value={fields.subtitle}
            maxLength={120}
            onChange={(e) => set({ subtitle: e.target.value })}
            className="w-full"
          />
        </label>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-ink-2">Colour</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {SWATCHES.map((c) => (
            <button
              key={c || 'accent'}
              type="button"
              aria-label={c || 'Studio accent'}
              data-tip={c ? c : 'Studio accent'}
              onClick={() => set({ accent: c })}
              className={cn(
                'size-6 rounded-full ring-offset-2 ring-offset-panel transition',
                fields.accent === c
                  ? 'ring-2 ring-white'
                  : 'ring-1 ring-white/15 hover:ring-white/40',
                !c && 'accent-gradient',
              )}
              style={c ? { background: c } : undefined}
            />
          ))}
          <label
            className="relative grid size-6 cursor-pointer place-items-center overflow-hidden rounded-full ring-1 ring-white/15"
            data-tip="Any colour"
          >
            <span className="size-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" />
            <input
              type="color"
              value={fields.accent || '#7c6cff'}
              onChange={(e) => set({ accent: e.target.value })}
              className="absolute inset-0 cursor-pointer opacity-0"
              aria-label="Any colour"
            />
          </label>
        </div>
      </div>
      {t.marquee && (
        <Slider
          label="Speed"
          value={fields.speed}
          min={0.25}
          max={4}
          step={0.25}
          format={(v) => `${v}×`}
          onChange={(speed) => set({ speed })}
        />
      )}
    </div>
  );
}

function EditDraft({
  draft,
  onChange,
  onDone,
}: {
  draft: Fields;
  onChange: (f: Fields) => void;
  onDone: () => void;
}) {
  const studioMode = useStudioStore((s) => s.studioMode);
  const addItem = useStudioStore((s) => s.addItem);
  const select = useUiStore((s) => s.select);
  const add = (to: 'edit' | 'live'): void => {
    const t = TEMPLATES[draft.template];
    const item: TextSceneItem = {
      id: crypto.randomUUID(),
      type: 'text',
      ...draft,
      visible: true,
      placement: { ...t.placement },
    };
    const sceneId = addItem(to, item);
    select({ sceneId, itemId: item.id, stage: studioMode ? to : 'single' });
    onDone();
  };
  return (
    <div className="flex flex-col gap-4 p-3">
      <button
        type="button"
        onClick={onDone}
        className="flex items-center gap-1.5 self-start text-xs text-ink-3 hover:text-ink"
      >
        <ArrowLeft size={13} /> Templates
      </button>
      <Fields fields={draft} set={(p) => onChange({ ...draft, ...p })} />
      <div className="flex gap-2">
        {studioMode && (
          <Button icon={Eye} className="flex-1" onClick={() => add('edit')}>
            Preview
          </Button>
        )}
        <Button variant="live" icon={Radio} className="flex-1" onClick={() => add('live')}>
          Go live
        </Button>
      </div>
    </div>
  );
}

function EditExisting({ item, sceneId }: { item: TextSceneItem; sceneId: string }) {
  const update = useStudioStore((s) => s.updateItem);
  const select = useUiStore((s) => s.select);
  return (
    <div className="flex flex-col gap-4 p-3">
      <button
        type="button"
        onClick={() => select(null)}
        className="flex items-center gap-1.5 self-start text-xs text-ink-3 hover:text-ink"
      >
        <ArrowLeft size={13} /> All text
      </button>
      <div className="text-[13px] font-semibold">{TEMPLATES[item.template].name}</div>
      <Fields fields={item} set={(p) => update(sceneId, item.id, p)} />
      <p className="text-[11px] text-ink-3">
        Changes show on the picture as you type. Drag it to move it; pull its corner to resize.
      </p>
    </div>
  );
}

/** The text in the scene being worked on, to pick and edit. */
function InScene() {
  const studioMode = useStudioStore((s) => s.studioMode);
  const sceneId = useStudioStore((s) => (s.studioMode ? s.previewSceneId : s.activeSceneId));
  const texts = useStudioStore((s) => s.items[sceneId] ?? NO_ITEMS).filter(
    (i): i is TextSceneItem => i.type === 'text',
  );
  const select = useUiStore((s) => s.select);
  if (texts.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2 px-0.5 text-[10.5px] font-semibold tracking-[0.1em] text-ink-3 uppercase">
        In this scene{studioMode ? ' (Edit)' : ''}
      </h3>
      <ul className="flex flex-col gap-1">
        {texts.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() =>
                select({ sceneId, itemId: t.id, stage: studioMode ? 'edit' : 'single' })
              }
              className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left hover:bg-white/[0.05]"
            >
              <Type size={14} className="shrink-0 text-ink-3" />
              <span className="min-w-0 flex-1 truncate text-[12.5px]">
                {t.title || TEMPLATES[t.template].name}
              </span>
              {!t.visible && <span className="text-[10.5px] text-ink-3">hidden</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
