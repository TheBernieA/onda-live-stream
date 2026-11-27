import { ANCHORS, type Anchor } from '../overlay/logoPlacement';
import { cn } from '../lib/cn';

/**
 * The nine places something can be pinned to on the picture, as a 3×3 grid of dots: the
 * item toolbar's (small) and the logo's (large).
 */
export function AnchorGrid({
  value,
  onChange,
  label,
  size = 'sm',
}: {
  value: Anchor | null;
  onChange: (a: Anchor) => void;
  label: string;
  size?: 'sm' | 'lg';
}) {
  const lg = size === 'lg';
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'grid grid-cols-3',
        lg
          ? 'w-[84px] gap-1 rounded-xl border border-line bg-bg/50 p-1.5'
          : 'gap-px rounded-md p-0.5',
      )}
    >
      {ANCHORS.map((a) => {
        const name = a.replace('-', ' ');
        const on = value === a;
        return (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={name}
            data-tip={name}
            onClick={() => onChange(a)}
            className={cn(
              'group grid place-items-center',
              lg
                ? 'aspect-square rounded-md hover:bg-white/[0.06]'
                : 'size-3 rounded-[3px] hover:bg-white/10',
            )}
          >
            <span
              className={cn(
                lg ? 'size-2 rounded-[3px] transition' : 'size-1 rounded-[1px]',
                on
                  ? cn('bg-accent', lg && 'scale-125')
                  : lg
                    ? 'bg-white/15 group-hover:bg-white/35'
                    : 'bg-white/30',
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
