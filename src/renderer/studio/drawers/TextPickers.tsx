import { useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Check, ChevronDown, Search } from 'lucide-react';
import { Button } from '../components/Button';
import { TextInput } from '../components/Field';
import { Popover } from '../components/Popover';
import { cn } from '../lib/cn';
import {
  canListFonts,
  fontFamily,
  fontName,
  FONT_PRESETS,
  installedFamilies,
  localFont,
} from '../text/fonts';
import { type TextAlign } from '../text/templates';

export function AlignPicker({
  value,
  onChange,
}: {
  value: TextAlign;
  onChange: (a: TextAlign) => void;
}) {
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
export function FontPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (font: string) => void;
}) {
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
