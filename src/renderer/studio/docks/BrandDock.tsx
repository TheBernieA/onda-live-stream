import { useRef, useState, type DragEvent } from 'react';
import { ImagePlus, RefreshCw, Trash, Upload } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { Slider } from '../components/Slider';
import { Switch } from '../components/Switch';
import { cn } from '../lib/cn';
import { LOGO_ACCEPT, loadLogo } from '../overlay/loadLogo';
import { ANCHORS, logoBox, type Anchor } from '../overlay/logoPlacement';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';

const pct = (v: number): string => `${Math.round(v * 100)}%`;

/** Pick a logo file (button or drop) and hand it to the studio, or explain what went wrong. */
function useLogoPicker() {
  const input = useRef<HTMLInputElement>(null);
  const setLogo = useStudioStore((s) => s.setLogo);
  const notify = useUiStore((s) => s.notify);
  const take = (file: File | undefined): void => {
    if (!file) return;
    loadLogo(file).then(
      (logo) => setLogo({ ...logo, visible: true }),
      (e: unknown) =>
        notify({
          tone: 'error',
          title: 'Logo not added',
          body: e instanceof Error ? e.message : String(e),
        }),
    );
  };
  const picker = (
    <input
      ref={input}
      type="file"
      accept={LOGO_ACCEPT}
      hidden
      onChange={(e) => {
        take(e.target.files?.[0]);
        e.target.value = '';
      }}
    />
  );
  return { picker, open: () => input.current?.click(), take };
}

export function BrandDock() {
  const logo = useStudioStore((s) => s.logo);
  const setLogo = useStudioStore((s) => s.setLogo);
  const placeLogo = useStudioStore((s) => s.placeLogo);
  const { picker, open, take } = useLogoPicker();
  const [over, setOver] = useState(false);

  const onDrop = (e: DragEvent): void => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files[0]);
  };
  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (e.dataTransfer.types.includes('Files')) {
        e.preventDefault();
        setOver(true);
      }
    },
    onDragLeave: () => setOver(false),
    onDrop,
  };

  if (!logo.src) {
    return (
      <div className="p-2.5">
        {picker}
        <button
          type="button"
          onClick={open}
          {...dropProps}
          className={cn(
            'flex w-full flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition',
            over
              ? 'border-accent bg-accent/10'
              : 'border-line-strong hover:border-accent/50 hover:bg-white/[0.02]',
          )}
        >
          <span className="grid size-10 place-items-center rounded-xl bg-raised">
            <Upload size={18} />
          </span>
          <span className="text-[13px] font-medium">Add your logo</span>
          <span className="text-[11.5px] text-ink-3">
            Drop an image or click · PNG or SVG with transparency looks best
          </span>
        </button>
      </div>
    );
  }

  const anchor = (a: Anchor): void => placeLogo({ ...logo, anchor: a });

  return (
    <div className="flex flex-col gap-4 p-3" {...dropProps}>
      {picker}
      <div className="flex items-center gap-3">
        <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-[conic-gradient(#1a1a22_25%,#121218_0_50%,#1a1a22_0_75%,#121218_0)] bg-size-[12px_12px] p-1.5">
          <img src={logo.src} alt="" className="max-h-full max-w-full object-contain" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium">{logo.name || 'Logo'}</div>
          <div className="text-[11.5px] text-ink-3">
            {logo.visible ? 'On the picture' : 'Hidden'}
          </div>
        </div>
        <Switch
          checked={logo.visible}
          label="Show logo"
          onChange={(visible) => setLogo({ visible })}
        />
      </div>

      <div className="flex gap-3">
        <div>
          <div className="mb-1.5 text-xs text-ink-2">Position</div>
          <div
            role="radiogroup"
            aria-label="Logo position"
            className="grid w-[84px] grid-cols-3 gap-1 rounded-xl border border-line bg-bg/50 p-1.5"
          >
            {ANCHORS.map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={logo.anchor === a}
                aria-label={a.replace('-', ' ')}
                onClick={() => anchor(a)}
                className="group grid aspect-square place-items-center rounded-md hover:bg-white/[0.06]"
              >
                <span
                  className={cn(
                    'size-2 rounded-[3px] transition',
                    logo.anchor === a
                      ? 'accent-gradient scale-125'
                      : 'bg-white/15 group-hover:bg-white/35',
                  )}
                />
              </button>
            ))}
          </div>
        </div>
        <p className="flex-1 self-end text-[11.5px] leading-relaxed text-ink-3">
          {logo.anchor
            ? 'Pinned. Or drag the logo on the preview to place it anywhere.'
            : 'Placed freely. Pick a spot to pin it to a corner or edge.'}
        </p>
      </div>

      <Slider
        label="Size"
        value={logo.size}
        min={0.03}
        max={0.4}
        step={0.005}
        format={pct}
        onChange={(size) => placeLogo({ ...logo, ...fit({ ...logo, size }) })}
      />
      <Slider
        label="Opacity"
        value={logo.opacity}
        min={0.1}
        max={1}
        step={0.01}
        format={pct}
        onChange={(opacity) => setLogo({ opacity })}
      />
      <Slider
        label="Edge margin"
        value={logo.margin}
        min={0}
        max={0.08}
        step={0.0025}
        format={pct}
        disabled={!logo.anchor}
        onChange={(margin) => placeLogo({ ...logo, margin })}
      />

      <div className="flex gap-2">
        <Button size="sm" icon={RefreshCw} onClick={open} className="flex-1">
          Replace
        </Button>
        <IconButton
          icon={Trash}
          label="Remove logo"
          onClick={() => setLogo({ src: null, name: '' })}
        />
      </div>
    </div>
  );
}

/** A freely placed logo that grows keeps its top-left corner but stays on the picture. */
function fit(l: {
  anchor: Anchor | null;
  x: number;
  y: number;
  size: number;
  margin: number;
  aspect: number;
}) {
  const b = logoBox(l, l.aspect);
  return { size: l.size, x: b.x, y: b.y };
}

export function BrandActions() {
  const has = useStudioStore((s) => s.logo.src !== null);
  const { picker, open } = useLogoPicker();
  if (has) return null;
  return (
    <>
      {picker}
      <IconButton icon={ImagePlus} label="Add logo" size="sm" onClick={open} />
    </>
  );
}
