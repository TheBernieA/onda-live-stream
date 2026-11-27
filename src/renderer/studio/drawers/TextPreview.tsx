import { cn } from '../lib/cn';
import { motionAnimation } from '../text/motion';
import { TEMPLATES, textAspect } from '../text/templates';
import { TextGraphic } from '../text/TextGraphic';
import { type Fields } from './textFields';

/** A small "picture" with the text on it, where it will sit, playing its entrance. */
export function Preview({
  fields,
  play = 0,
  large,
}: {
  fields: Fields;
  play?: number;
  large?: boolean;
}) {
  const t = TEMPLATES[fields.template];
  const aspect = textAspect(fields);
  const full = t.placement.size >= 1;
  return (
    <div
      className={cn(
        'relative overflow-hidden bg-panel',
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
