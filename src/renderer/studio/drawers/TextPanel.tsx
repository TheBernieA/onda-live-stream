import { useMemo, useState, type ReactNode } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Search,
  Trash,
  Type,
  X,
} from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { TextInput } from '../components/Field';
import { Popover } from '../components/Popover';
import { SectionLabel } from '../components/SectionLabel';
import { Segmented } from '../components/Segmented';
import { Slider } from '../components/Slider';
import { cn } from '../lib/cn';
import { PlaceButtons } from '../scenes/PlaceButtons';
import { NO_ITEMS, type TextSceneItem } from '../scenes/sceneItems';
import { sceneFor, type StageTarget } from '../scenes/sceneModel';
import { usePlaceItem } from '../scenes/usePlaceItem';
import { deleteTextStyle, removeSceneItem } from '../state/deletions';
import { useStudioStore } from '../state/studio';
import { styleOf, useTextStylesStore, type TextStyle } from '../state/textStyles';
import { editStage, useUiStore } from '../state/ui';
import {
  canListFonts,
  fontFamily,
  fontName,
  FONT_PRESETS,
  installedFamilies,
  localFont,
} from '../text/fonts';
import { MOTION_HINT, MOTION_LABEL, motionAnimation, TEXT_MOTIONS } from '../text/motion';
import {
  LOOK_LABEL,
  MAX_LINES,
  TEMPLATES,
  TEXT_LOOKS,
  TEXT_TEMPLATES,
  textAspect,
  type TextAlign,
  type TextTemplateId,
  type TextWeight,
} from '../text/templates';
import { TextGraphic, type TextLike } from '../text/TextGraphic';
import { DrawerFrame } from './Drawer';

/** Accent colours ('' follows the studio's accent). */
const SWATCHES = ['', '#ff3358', '#f5b942', '#34d399', '#38bdf8', '#ffffff', '#111114'];
/** Custom text's word colours ('' is white). */
const INK_SWATCHES = ['', '#111114', '#f5b942', '#ff3358', '#34d399', '#38bdf8'];

type Fields = TextLike & Pick<TextSceneItem, 'motion'>;

const fromTemplate = (template: TextTemplateId, style?: TextStyle): Fields => ({
  template,
  title: TEMPLATES[template].defaults.title,
  subtitle: TEMPLATES[template].defaults.subtitle,
  accent: '',
  speed: 1,
  font: '',
  motion: TEMPLATES[template].motion,
  color: '',
  align: 'center',
  weight: 'bold',
  look: 'shadow',
  ...(style ? styleOf(style) : {}),
});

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
          <Labelled label="Text" hint={`Up to ${MAX_LINES} lines`}>
            <textarea
              value={fields.title}
              maxLength={300}
              rows={Math.min(MAX_LINES, Math.max(2, fields.title.split('\n').length))}
              onChange={(e) =>
                set({ title: e.target.value.split('\n').slice(0, MAX_LINES).join('\n') })
              }
              className="no-drag w-full resize-none rounded-[10px] border border-line bg-bg/70 px-3 py-2 text-[13px] leading-snug text-ink transition outline-none placeholder:text-ink-3 hover:border-line-strong focus:border-accent/60 focus:ring-3 focus:ring-accent/15"
              placeholder="Type your text"
            />
          </Labelled>
        ) : (
          <Labelled label={t.marquee ? 'Scrolling text' : 'Title'}>
            <TextInput
              value={fields.title}
              maxLength={300}
              onChange={(e) => set({ title: e.target.value })}
              className="w-full"
            />
          </Labelled>
        )}
        {t.subtitle && (
          <Labelled label={fields.template === 'ticker' ? 'Label' : 'Second line'}>
            <TextInput
              value={fields.subtitle}
              maxLength={120}
              onChange={(e) => set({ subtitle: e.target.value })}
              className="w-full"
            />
          </Labelled>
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
        <Labelled label="Font">
          <FontPicker value={fields.font} onChange={(font) => set({ font })} />
        </Labelled>
        {custom && (
          <>
            <Labelled label="Look">
              <Segmented
                label="Look"
                size="sm"
                value={fields.look}
                onChange={(look) => set({ look })}
                options={TEXT_LOOKS.map((l) => ({ value: l, label: LOOK_LABEL[l] }))}
              />
            </Labelled>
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
            <Labelled label="Text colour">
              <Swatches
                value={fields.color}
                options={INK_SWATCHES}
                fallback="#ffffff"
                emptyLabel="White"
                onChange={(color) => set({ color })}
              />
            </Labelled>
          </>
        )}
        {(!custom || boxed) && (
          <Labelled label={custom ? 'Box colour' : 'Colour'}>
            <Swatches
              value={fields.accent}
              options={SWATCHES}
              fallback="#7c6cff"
              emptyLabel="Studio accent"
              onChange={(accent) => set({ accent })}
            />
          </Labelled>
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

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <SectionLabel>{title}</SectionLabel>
        <span className="h-px flex-1 bg-line" />
      </div>
      {children}
    </section>
  );
}

function Labelled({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-medium text-ink-2">{label}</span>
        {hint && <span className="text-[10.5px] text-ink-3">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** A small "picture" with the text on it, where it will sit, playing its entrance. */
function Preview({ fields, play = 0, large }: { fields: Fields; play?: number; large?: boolean }) {
  const t = TEMPLATES[fields.template];
  const aspect = textAspect(fields);
  const full = t.placement.size >= 1;
  return (
    <div
      className={cn(
        'relative overflow-hidden bg-[#121317]',
        large ? 'aspect-video rounded-xl border border-line' : 'aspect-[16/6]',
      )}
    >
      {/* Title-safe guides, as on a broadcast monitor. */}
      <span className="pointer-events-none absolute inset-[6%] rounded-[2px] border border-dashed border-white/[0.06]" />
      <div
        key={play}
        className={cn(
          'absolute',
          t.placement.anchor === 'center'
            ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
            : full
              ? 'inset-x-0'
              : 'left-[5%]',
          t.placement.anchor?.startsWith('bottom') && 'bottom-[8%]',
          t.placement.anchor === 'bottom' && full && 'bottom-0',
          t.placement.anchor === 'top' && 'top-[8%]',
        )}
        style={{
          width: full ? '100%' : `${Math.min(88, t.placement.size * (large ? 100 : 140))}%`,
          aspectRatio: `${1 / aspect}`,
          maxHeight: '84%',
        }}
      >
        <div
          className="size-full"
          style={{ animation: play ? motionAnimation(fields.motion, 'in') : undefined }}
        >
          <TextGraphic item={fields} />
        </div>
      </div>
    </div>
  );
}

function Swatches({
  value,
  options,
  fallback,
  emptyLabel,
  onChange,
}: {
  value: string;
  options: string[];
  fallback: string;
  emptyLabel: string;
  onChange: (c: string) => void;
}) {
  const custom = value !== '' && !options.includes(value);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((c) => (
        <button
          key={c || 'default'}
          type="button"
          aria-label={c || emptyLabel}
          aria-pressed={value === c}
          data-tip={c || emptyLabel}
          onClick={() => onChange(c)}
          className={cn(
            'size-6 rounded-full ring-offset-2 ring-offset-panel transition',
            value === c ? 'ring-2 ring-ink' : 'ring-1 ring-white/15 hover:ring-white/40',
            !c && emptyLabel === 'Studio accent' && 'bg-accent',
            !c && emptyLabel === 'White' && 'bg-white',
          )}
          style={c ? { background: c } : undefined}
        />
      ))}
      <label
        className={cn(
          'relative grid size-6 cursor-pointer place-items-center overflow-hidden rounded-full ring-offset-2 ring-offset-panel transition',
          custom ? 'ring-2 ring-ink' : 'ring-1 ring-white/15 hover:ring-white/40',
        )}
        data-tip="Any colour"
        style={{ background: custom ? value : 'var(--color-raised)' }}
      >
        {!custom && <Plus size={12} className="text-ink-2" />}
        <input
          type="color"
          value={value || fallback}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Any colour"
        />
      </label>
    </div>
  );
}

function AlignPicker({ value, onChange }: { value: TextAlign; onChange: (a: TextAlign) => void }) {
  const options: { value: TextAlign; icon: typeof AlignLeft; label: string }[] = [
    { value: 'left', icon: AlignLeft, label: 'Align left' },
    { value: 'center', icon: AlignCenter, label: 'Centre' },
    { value: 'right', icon: AlignRight, label: 'Align right' },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Alignment"
      className="inline-flex rounded-[10px] border border-line bg-bg/60 p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.label}
          data-tip={o.label}
          onClick={() => onChange(o.value)}
          className={cn(
            'grid h-6 w-7 place-items-center rounded-lg transition',
            value === o.value ? 'bg-raised text-ink' : 'text-ink-3 hover:text-ink',
          )}
        >
          <o.icon size={13} />
        </button>
      ))}
    </div>
  );
}

// ——— Fonts ————————————————————————————————————————————————————————————————————————

/**
 * The font: the template's own, a preset, or one installed on this computer (asked for once;
 * each name shown in its own face).
 */
function FontPicker({ value, onChange }: { value: string; onChange: (font: string) => void }) {
  const [families, setFamilies] = useState<string[] | null>(null);
  const [problem, setProblem] = useState(false);
  const [query, setQuery] = useState('');
  const loadMine = (): void => {
    setProblem(false);
    void installedFamilies().then((list) => {
      if (list) setFamilies(list);
      else setProblem(true);
    });
  };
  const q = query.trim().toLowerCase();
  const mine = (families ?? []).filter((f) => !q || f.toLowerCase().includes(q)).slice(0, 200);
  const presets = FONT_PRESETS.filter((f) => !q || f.name.toLowerCase().includes(q));

  return (
    <Popover
      align="start"
      className="flex max-h-[420px] w-72 flex-col"
      anchorClassName="w-full"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            'flex h-9 w-full items-center gap-2 rounded-[10px] border bg-bg/70 pr-2.5 pl-3 text-left text-[13px] transition',
            open
              ? 'border-accent/60 ring-3 ring-accent/15'
              : 'border-line hover:border-line-strong',
          )}
        >
          <span className="min-w-0 flex-1 truncate" style={{ fontFamily: fontFamily(value) }}>
            {fontName(value)}
          </span>
          <ChevronDown
            size={14}
            className={cn('text-ink-3 transition-transform', open && 'rotate-180')}
          />
        </button>
      )}
    >
      {(close) => {
        const pick = (font: string): void => {
          onChange(font);
          close();
        };
        return (
          <>
            <div className="relative mb-1.5 shrink-0">
              <Search
                size={13}
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3"
              />
              <TextInput
                value={query}
                autoFocus
                placeholder="Search fonts"
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-8"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {!q && <FontRow name="Template font" chosen={value === ''} onPick={() => pick('')} />}
              {presets.map((f) => (
                <FontRow
                  key={f.id}
                  name={f.name}
                  family={f.stack}
                  chosen={value === f.id}
                  onPick={() => pick(f.id)}
                />
              ))}
              <div className="mx-2 mt-2 mb-1 text-[10.5px] font-medium text-ink-3">
                On this computer
              </div>
              {families ? (
                mine.length ? (
                  mine.map((f) => (
                    <FontRow
                      key={f}
                      name={f}
                      family={`"${f}"`}
                      chosen={value === localFont(f)}
                      onPick={() => pick(localFont(f))}
                    />
                  ))
                ) : (
                  <p className="px-2 py-1.5 text-[11.5px] text-ink-3">No font matches.</p>
                )
              ) : canListFonts() ? (
                <div className="flex flex-col gap-1.5 px-2 py-1.5">
                  <p className="text-[11.5px] leading-snug text-ink-3">
                    Use any font you’ve installed, your brand’s included.
                    {problem && ' Onda couldn’t read the list; try again.'}
                  </p>
                  <Button size="sm" className="self-start" onClick={loadMine}>
                    Show my fonts
                  </Button>
                </div>
              ) : (
                <p className="px-2 py-1.5 text-[11.5px] text-ink-3">
                  This computer can’t list its fonts here.
                </p>
              )}
            </div>
          </>
        );
      }}
    </Popover>
  );
}

function FontRow({
  name,
  family,
  chosen,
  onPick,
}: {
  name: string;
  family?: string;
  chosen: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={chosen}
      onClick={onPick}
      className={cn(
        'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[14px] transition hover:bg-hover',
        chosen && 'bg-hover',
      )}
    >
      <span className="min-w-0 flex-1 truncate" style={{ fontFamily: family }}>
        {name}
      </span>
      {chosen && <Check size={13} className="shrink-0 text-accent" />}
    </button>
  );
}

// ——— Saved styles —————————————————————————————————————————————————————————————————

function StyleChip({
  style,
  active,
  onClick,
  onRemove,
}: {
  style: TextStyle;
  active?: boolean;
  onClick: () => void;
  onRemove?: () => void;
}) {
  return (
    <span
      className={cn(
        'group inline-flex h-7 items-center rounded-full border text-[12px] transition',
        active ? 'border-accent/60 bg-accent/12' : 'border-line hover:border-line-strong',
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className="flex h-full items-center gap-1.5 pr-2.5 pl-1.5"
        data-tip={`${fontName(style.font)} · ${LOOK_LABEL[style.look]} · ${MOTION_LABEL[style.motion]}`}
      >
        <span
          className="size-4 rounded-full ring-1 ring-white/20"
          style={{ background: style.accent || 'var(--accent)' }}
        />
        <span className="max-w-[120px] truncate" style={{ fontFamily: fontFamily(style.font) }}>
          {style.name}
        </span>
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label={`Delete the style ${style.name}`}
          onClick={onRemove}
          className="-ml-1 mr-1 grid size-5 place-items-center rounded-full text-ink-3 opacity-0 transition group-hover:opacity-100 hover:bg-hover hover:text-ink"
        >
          <X size={11} />
        </button>
      )}
    </span>
  );
}

/** Apply a saved style, or save this text's look as one. */
function SavedStyles({ fields, set }: { fields: Fields; set: (patch: Partial<Fields>) => void }) {
  const styles = useTextStylesStore((s) => s.styles);
  const save = useTextStylesStore((s) => s.save);
  const [naming, setNaming] = useState<string | null>(null);
  const current = JSON.stringify(styleOf(fields));
  const commit = (): void => {
    if (naming === null) return;
    save(naming, styleOf(fields));
    setNaming(null);
  };
  return (
    <Group title="Saved styles">
      {styles.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {styles.map((st) => (
            <StyleChip
              key={st.id}
              style={st}
              active={JSON.stringify(styleOf(st)) === current}
              onClick={() => set(styleOf(st))}
              onRemove={() => void deleteTextStyle(st.id)}
            />
          ))}
        </div>
      ) : (
        <p className="text-[11px] leading-snug text-ink-3">
          Save this font, colours, look and motion to use on any text in one click.
        </p>
      )}
      {naming === null ? (
        <Button size="sm" icon={Bookmark} className="self-start" onClick={() => setNaming('')}>
          Save this style
        </Button>
      ) : (
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            commit();
          }}
        >
          <TextInput
            value={naming}
            autoFocus
            maxLength={40}
            placeholder="Style name"
            onChange={(e) => setNaming(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setNaming(null);
            }}
            className="min-w-0 flex-1"
          />
          <Button size="sm" variant="primary" type="submit">
            Save
          </Button>
          <IconButton size="sm" icon={X} label="Cancel" onClick={() => setNaming(null)} />
        </form>
      )}
    </Group>
  );
}
