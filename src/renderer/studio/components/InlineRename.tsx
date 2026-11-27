import { useRef } from 'react';

/**
 * A name edited in place, the same everywhere: it opens with the name selected, Enter or
 * clicking away keeps it, Escape leaves it as it was. `onCommit` gets the trimmed text (the
 * caller decides what an empty one means); `onDone` closes the field either way.
 */
export function InlineRename({
  initial,
  label,
  maxLength,
  placeholder,
  onCommit,
  onDone,
  className,
}: {
  initial: string;
  label: string;
  maxLength: number;
  placeholder?: string;
  onCommit: (value: string) => void;
  onDone: () => void;
  className?: string;
}) {
  const cancelled = useRef(false);
  return (
    <input
      autoFocus
      defaultValue={initial}
      placeholder={placeholder}
      maxLength={maxLength}
      aria-label={label}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          e.stopPropagation();
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        if (!cancelled.current) onCommit(e.currentTarget.value.trim());
        onDone();
      }}
      className={className}
    />
  );
}
