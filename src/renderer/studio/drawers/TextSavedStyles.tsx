import { Group } from './TextGroup';
import { useState } from 'react';
import { Bookmark, X } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { TextInput } from '../components/Field';
import { cn } from '../lib/cn';
import { deleteTextStyle } from '../state/deletions';
import { styleOf, useTextStylesStore, type TextStyle } from '../state/textStyles';
import { fontFamily, fontName } from '../text/fonts';
import { MOTION_LABEL } from '../text/motion';
import { LOOK_LABEL } from '../text/templates';
import { type Fields } from './textFields';

export function StyleChip({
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
export function SavedStyles({
  fields,
  set,
}: {
  fields: Fields;
  set: (patch: Partial<Fields>) => void;
}) {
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
