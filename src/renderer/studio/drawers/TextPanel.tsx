import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Eye, EyeOff, Plus, RotateCcw, Trash, Type } from 'lucide-react';
import { IconButton } from '../components/Button';
import { StackedField, TextArea, TextInput } from '../components/Field';
import { SectionLabel } from '../components/SectionLabel';
import { Segmented } from '../components/Segmented';
import { Slider } from '../components/Slider';
import { Swatches } from '../components/Swatches';
import { cn } from '../lib/cn';
import { PlaceButtons } from '../scenes/PlaceButtons';
import { NO_ITEMS, type TextSceneItem } from '../scenes/sceneItems';
import { sceneFor, type StageTarget } from '../scenes/sceneModel';
import { usePlaceItem } from '../scenes/usePlaceItem';
import { removeSceneItem } from '../state/deletions';
import { useStudioStore } from '../state/studio';
import { useTextStylesStore, type TextStyle } from '../state/textStyles';
import { editStage, useUiStore } from '../state/ui';
import { fontFamily } from '../text/fonts';
import { MOTION_HINT, MOTION_LABEL, TEXT_MOTIONS } from '../text/motion';
import {
  LOOK_LABEL,
  MAX_LINES,
  TEMPLATES,
  TEXT_LOOKS,
  TEXT_TEMPLATES,
  type TextTemplateId,
  type TextWeight,
} from '../text/templates';
import { DrawerFrame } from './Drawer';
import { type Fields, fromTemplate } from './textFields';
import { AlignPicker, FontPicker } from './TextPickers';
import { SavedStyles, StyleChip } from './TextSavedStyles';
import { Preview } from './TextPreview';
import { Group } from './TextGroup';

/** Accent colours ('' follows the studio's accent). */
const SWATCHES = ['', '#ff3358', '#f5b942', '#34d399', '#38bdf8', '#ffffff', '#111114'];

/** Custom text's word colours ('' is white). */
const INK_SWATCHES = ['', '#111114', '#f5b942', '#ff3358', '#34d399', '#38bdf8'];

/** Text: custom text and templates (lower thirds, tickers, titles), and the text in the scene. */
export function TextPanel() {
  const selected = useUiStore((s) => s.selected);
  const selectedText = useStudioStore((s) => {
    const it = selected
      ? s.items[selected.sceneId]?.find((i) => i.id === selected.itemId)
      : undefined;
    return it?.type === 'text' ? it : undefined;
  });
  const [draft, setDraft] = useState<Fields | null>(null);

  if (selectedText && selected)
    return (
      <EditExisting
        item={selectedText}
        sceneId={selected.sceneId}
        onLive={selected.stage === 'live'}
      />
    );
  if (draft) return <EditDraft draft={draft} onChange={setDraft} onDone={() => setDraft(null)} />;
  return (
    <DrawerFrame title="Text">
      <Gallery onPick={(t, style) => setDraft(fromTemplate(t, style))} />
    </DrawerFrame>
  );
}

// ——— Gallery ——————————————————————————————————————————————————————————————————————

function Gallery({ onPick }: { onPick: (t: TextTemplateId, style?: TextStyle) => void }) {
  const styles = useTextStylesStore((s) => s.styles);
  return (
    <div className="flex flex-col gap-5 p-3">
      <button
        type="button"
        onClick={() => onPick('custom')}
        className="group surface-raised flex items-center gap-3 rounded-xl p-2.5 text-left transition hover:border-line-strong"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-bg text-[19px] font-semibold tracking-tight text-ink">
          Aa
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold">Custom text</span>
          <span className="block text-[11.5px] leading-snug text-ink-3">
            Your own words, in any font, colour and look.
          </span>
        </span>
        <span className="grid size-7 place-items-center rounded-md bg-white/[0.06] text-ink-2 transition group-hover:bg-ink group-hover:text-bg">
          <Plus size={15} />
        </span>
      </button>

      {styles.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionLabel className="px-0.5">Start from a saved style</SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {styles.map((st) => (
              <StyleChip key={st.id} style={st} onClick={() => onPick('custom', st)} />
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <SectionLabel className="px-0.5">Templates</SectionLabel>
        <ul className="flex flex-col gap-2">
          {TEXT_TEMPLATES.filter((t) => t !== 'custom').map((t) => (
            <li key={t}>
              <button
                type="button"
                onClick={() => onPick(t)}
                className="group surface-raised w-full overflow-hidden rounded-xl text-left transition hover:border-line-strong"
              >
                <Preview fields={fromTemplate(t)} />
                <div className="flex items-center gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold">{TEMPLATES[t].name}</div>
                    <div className="text-[11px] leading-snug text-ink-3">{TEMPLATES[t].blurb}</div>
                  </div>
                  <span className="grid size-6 shrink-0 place-items-center rounded-md text-ink-3 opacity-0 transition group-hover:bg-white/[0.06] group-hover:text-ink group-hover:opacity-100">
                    <Plus size={14} />
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <InScene />
    </div>
  );
}

/** The text in the scene being worked on: edit one, or show and hide it. */
function InScene() {
  const studioMode = useStudioStore((s) => s.studioMode);
  const sceneId = useStudioStore((s) => sceneFor(s, 'edit'));
  const items = useStudioStore((s) => s.items[sceneId] ?? NO_ITEMS);
  const texts = useMemo(() => items.filter((i): i is TextSceneItem => i.type === 'text'), [items]);
  const update = useStudioStore((s) => s.updateItem);
  const select = useUiStore((s) => s.select);
  if (texts.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <SectionLabel className="px-0.5">In this scene{studioMode ? ' (Preview)' : ''}</SectionLabel>
      <ul className="surface-raised flex flex-col overflow-hidden rounded-xl">
        {texts.map((t, i) => (
          <li key={t.id} className={cn('group flex items-center', i > 0 && 'border-t border-line')}>
            <button
              type="button"
              onClick={() => select({ sceneId, itemId: t.id, stage: editStage(studioMode) })}
              className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left transition hover:bg-white/[0.04]"
            >
              <Type size={14} className="shrink-0 text-ink-3" />
              <span className="min-w-0 flex-1">
                <span
                  className={cn('block truncate text-[12.5px]', !t.visible && 'text-ink-3')}
                  style={{ fontFamily: fontFamily(t.font) }}
                >
                  {t.title.split('\n')[0] || TEMPLATES[t.template].name}
                </span>
                <span className="block text-[10.5px] text-ink-3">
                  {TEMPLATES[t.template].name}
                  {t.motion !== 'none' ? ` · ${MOTION_LABEL[t.motion]}` : ''}
                </span>
              </span>
            </button>
            <IconButton
              size="sm"
              icon={t.visible ? Eye : EyeOff}
              active={!t.visible}
              label={t.visible ? 'Hide' : 'Show'}
              className="mr-1.5"
              onClick={() => update(sceneId, t.id, { visible: !t.visible })}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

// ——— Editing ——————————————————————————————————————————————————————————————————————

function EditDraft({
  draft,
  onChange,
  onDone,
}: {
  draft: Fields;
  onChange: (f: Fields) => void;
  onDone: () => void;
}) {
  const placeItem = usePlaceItem();
  const empty = !draft.title.trim();
  const add = (to: StageTarget): void => {
    placeItem(to, () => {
      const item: TextSceneItem = {
        id: crypto.randomUUID(),
        type: 'text',
        ...draft,
        visible: true,
        placement: { ...TEMPLATES[draft.template].placement },
      };
      return item;
    });
    onDone();
  };
  return (
    <DrawerFrame
      title={TEMPLATES[draft.template].name}
      footer={
        <div className="border-t border-line p-3">
          <PlaceButtons onPlace={add} disabled={empty} />
        </div>
      }
    >
      <Editor
        fields={draft}
        set={(p) => onChange({ ...draft, ...p })}
        back={<BackButton label="All text" onClick={onDone} />}
      />
    </DrawerFrame>
  );
}

function EditExisting({
  item,
  sceneId,
  onLive,
}: {
  item: TextSceneItem;
  sceneId: string;
  onLive: boolean;
}) {
  const update = useStudioStore((s) => s.updateItem);
  const select = useUiStore((s) => s.select);
  return (
    <DrawerFrame
      title={TEMPLATES[item.template].name}
      actions={
        <>
          <IconButton
            size="sm"
            icon={item.visible ? Eye : EyeOff}
            active={!item.visible}
            label={item.visible ? 'Hide (plays its way out)' : 'Show (plays its way in)'}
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
        <div className="flex items-center gap-2 border-t border-line px-3 py-2.5 text-[11px] text-ink-3">
          <span
            className={cn('size-1.5 shrink-0 rounded-full', onLive ? 'bg-live' : 'bg-preview')}
          />
          <span className="min-w-0 flex-1">
            {onLive
              ? 'On Live: changes reach viewers as you make them.'
              : 'Changes show as you type.'}{' '}
            Drag it on the picture to move it; pull its corner to resize.
          </span>
        </div>
      }
    >
      <Editor
        fields={item}
        set={(p) => update(sceneId, item.id, p)}
        back={<BackButton label="All text" onClick={() => select(null)} />}
      />
    </DrawerFrame>
  );
}

function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-ml-1 flex items-center gap-1.5 self-start rounded-md px-1 py-0.5 text-xs text-ink-3 transition hover:text-ink"
    >
      <ArrowLeft size={13} /> {label}
    </button>
  );
}

/** Everything about one piece of text: its words, style and motion, over a live preview. */
function Editor({
  fields,
  set,
  back,
}: {
  fields: Fields;
  set: (patch: Partial<Fields>) => void;
  back: ReactNode;
}) {
  const t = TEMPLATES[fields.template];
  const custom = fields.template === 'custom';
  const [play, setPlay] = useState(0);
  const boxed = fields.look === 'box' || fields.look === 'pill';
  return (
    <div className="flex flex-col gap-5 p-3">
      {back}
      <div className="relative">
        <Preview fields={fields} play={play} large />
        {fields.motion !== 'none' && (
          <button
            type="button"
            onClick={() => setPlay((n) => n + 1)}
            className="absolute top-2 right-2 flex h-6 items-center gap-1 rounded-md bg-black/60 px-2 text-[10.5px] font-medium text-white/90 transition hover:bg-black/80"
          >
            <RotateCcw size={11} /> Replay
          </button>
        )}
      </div>

      <Group title="Words">
        {custom ? (
          <StackedField label="Text" aside={`Up to ${MAX_LINES} lines`}>
            <TextArea
              value={fields.title}
              maxLength={300}
              rows={Math.min(MAX_LINES, Math.max(2, fields.title.split('\n').length))}
              onChange={(e) =>
                set({ title: e.target.value.split('\n').slice(0, MAX_LINES).join('\n') })
              }
              placeholder="Type your text"
            />
          </StackedField>
        ) : (
          <StackedField label={t.marquee ? 'Scrolling text' : 'Title'}>
            <TextInput
              value={fields.title}
              maxLength={300}
              onChange={(e) => set({ title: e.target.value })}
              className="w-full"
            />
          </StackedField>
        )}
        {t.subtitle && (
          <StackedField label={fields.template === 'ticker' ? 'Label' : 'Second line'}>
            <TextInput
              value={fields.subtitle}
              maxLength={120}
              onChange={(e) => set({ subtitle: e.target.value })}
              className="w-full"
            />
          </StackedField>
        )}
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
      </Group>

      <Group title="Style">
        <StackedField label="Font">
          <FontPicker value={fields.font} onChange={(font) => set({ font })} />
        </StackedField>
        {custom && (
          <>
            <StackedField label="Look">
              <Segmented
                label="Look"
                size="sm"
                value={fields.look}
                onChange={(look) => set({ look })}
                options={TEXT_LOOKS.map((l) => ({ value: l, label: LOOK_LABEL[l] }))}
              />
            </StackedField>
            <div className="flex items-center gap-2">
              <Segmented<TextWeight>
                label="Weight"
                size="sm"
                value={fields.weight}
                onChange={(weight) => set({ weight })}
                options={[
                  { value: 'regular', label: 'Regular' },
                  { value: 'bold', label: 'Bold' },
                  { value: 'black', label: 'Heavy' },
                ]}
              />
              <span className="flex-1" />
              <AlignPicker value={fields.align} onChange={(align) => set({ align })} />
            </div>
            <StackedField label="Text colour">
              <Swatches
                value={fields.color}
                options={INK_SWATCHES}
                fallback="#ffffff"
                emptyLabel="White"
                onChange={(color) => set({ color })}
              />
            </StackedField>
          </>
        )}
        {(!custom || boxed) && (
          <StackedField label={custom ? 'Box colour' : 'Colour'}>
            <Swatches
              value={fields.accent}
              options={SWATCHES}
              fallback="#7c6cff"
              emptyLabel="Studio accent"
              emptyFill="accent"
              onChange={(accent) => set({ accent })}
            />
          </StackedField>
        )}
      </Group>

      <Group title="Motion">
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Motion">
          {TEXT_MOTIONS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={fields.motion === m}
              onClick={() => {
                set({ motion: m });
                setPlay((n) => n + 1);
              }}
              className={cn(
                'flex h-8 items-center justify-center rounded-lg border text-[12px] font-medium transition',
                fields.motion === m
                  ? 'border-accent/60 bg-accent/12 text-ink'
                  : 'border-line text-ink-3 hover:border-line-strong hover:text-ink',
              )}
            >
              {MOTION_LABEL[m]}
            </button>
          ))}
        </div>
        <p className="text-[11px] leading-snug text-ink-3">
          {MOTION_HINT[fields.motion]}
          {fields.motion !== 'none' && ' Plays when it’s shown, sent live or hidden.'}
        </p>
      </Group>

      <SavedStyles fields={fields} set={set} />
    </div>
  );
}
