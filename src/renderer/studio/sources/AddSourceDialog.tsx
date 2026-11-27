import { useState } from 'react';
import { ArrowRight, Check, Layers } from 'lucide-react';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { DRAWERS } from '../drawers/drawers';
import { cn } from '../lib/cn';
import { sceneFor } from '../scenes/sceneModel';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';
import {
  SOURCE_GROUPS,
  SOURCE_KINDS,
  SYSTEMS_LABEL,
  isAvailable,
  type SourceGroup,
  type SourceKind,
} from './catalog';
import { SectionLabel } from '../components/SectionLabel';

/** Sources › Add source: every kind of source, with what each does. */
export function AddSourceDialog() {
  const state = useUiStore((s) => s.sourcePicker);
  const close = useUiStore((s) => s.closeSourcePicker);
  if (!state) return null;
  return <Picker key={state.kind ?? 'none'} initial={state.kind} onClose={close} />;
}

function Picker({ initial, onClose }: { initial: string | undefined; onClose: () => void }) {
  const [selected, setSelected] = useState<string | undefined>(initial);
  const kind = SOURCE_KINDS.find((k) => k.id === selected);
  const studioMode = useStudioStore((s) => s.studioMode);
  const openDrawer = useUiStore((s) => s.openDrawer);
  const openSettings = useUiStore((s) => s.openSettings);
  const scene = useStudioStore((s) => s.scenes.find((x) => x.id === sceneFor(s, 'edit')));
  const [capture, media, onda] = SOURCE_GROUPS;

  return (
    <Modal
      title="Add source"
      subtitle={
        <>
          To {studioMode ? 'the Preview scene' : 'the scene'}{' '}
          <span className="text-ink-2">{scene?.name}</span>
        </>
      }
      onClose={onClose}
      width="w-[960px]"
      footer={
        <>
          <span className="text-xs text-ink-3">
            Cameras, media, text, visualizers, microphones and desktop audio work now; the rest are
            on their way.
          </span>
          <span className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {kind?.opens ? (
            <Button
              variant="primary"
              onClick={() => {
                if (kind.opens) openDrawer(kind.opens);
                onClose();
              }}
            >
              Open {DRAWERS[kind.opens].label}
            </Button>
          ) : kind?.settings ? (
            <Button
              variant="primary"
              onClick={() => {
                if (kind.settings) openSettings(kind.settings);
                onClose();
              }}
            >
              Open Settings › Audio
            </Button>
          ) : (
            <Button variant="primary" disabled>
              Add source · soon
            </Button>
          )}
        </>
      }
    >
      <div className="grid h-[min(560px,64vh)] grid-cols-[1fr_1fr_1.15fr] gap-3">
        <div className="min-h-0 overflow-y-auto pr-1">
          {capture && <Group group={capture} selected={selected} onSelect={setSelected} />}
          {media && <Group group={media} selected={selected} onSelect={setSelected} />}
        </div>
        <div className="min-h-0 overflow-y-auto border-l border-line pl-3">
          {onda && <Group group={onda} selected={selected} onSelect={setSelected} />}
        </div>
        <Details kind={kind} onClose={onClose} />
      </div>
    </Modal>
  );
}

function Group({
  group,
  selected,
  onSelect,
}: {
  group: SourceGroup;
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  return (
    <section className="mb-4">
      <SectionLabel className="mb-1.5 px-2.5">{group.label}</SectionLabel>
      <ul className="flex flex-col gap-0.5">
        {group.kinds.map((k) => {
          const on = k.id === selected;
          return (
            <li key={k.id}>
              <button
                type="button"
                onClick={() => onSelect(k.id)}
                aria-pressed={on}
                className={cn(
                  'flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13px] transition',
                  on
                    ? 'bg-white/[0.08] text-ink shadow-(--edge)'
                    : 'text-ink-2 hover:bg-white/[0.04] hover:text-ink',
                )}
              >
                <k.icon size={16} className={on ? 'text-accent' : 'text-ink-3'} strokeWidth={1.8} />
                <span className="flex-1 truncate">{k.name}</span>
                {isAvailable(k) && (
                  <span className="rounded-full bg-ok/12 px-1.5 text-[10px] font-semibold text-ok">
                    Now
                  </span>
                )}
                {k.systems !== 'both' && (
                  <span className="text-[10.5px] text-ink-3">{SYSTEMS_LABEL[k.systems]}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Details({ kind, onClose }: { kind: SourceKind | undefined; onClose: () => void }) {
  const openSettings = useUiStore((s) => s.openSettings);
  if (!kind) {
    return (
      <div className="surface-raised flex flex-col items-center justify-center rounded-2xl p-6 text-center">
        <span className="relative mb-4 grid size-14 place-items-center rounded-2xl border border-line-strong bg-raised">
          <Layers size={24} className="relative" />
        </span>
        <div className="text-[15px] font-semibold">Build your scenes from sources</div>
        <p className="mt-1.5 max-w-60 text-xs leading-relaxed text-ink-3">
          Cameras, screens, media and Onda’s own overlays. Pick one to see what it does.
        </p>
      </div>
    );
  }
  return (
    <div className="surface-raised flex flex-col rounded-2xl p-5">
      <div className="flex items-start justify-between">
        <span className="relative grid size-12 place-items-center rounded-2xl border border-line-strong bg-raised">
          <kind.icon size={22} className="relative" />
        </span>
        {isAvailable(kind) ? <Badge tone="ok">Available</Badge> : <Badge>Soon</Badge>}
      </div>
      <h3 className="mt-4 text-[16px] font-semibold">{kind.name}</h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{kind.summary}</p>
      <ul className="mt-4 flex flex-col gap-2">
        {kind.details.map((d) => (
          <li key={d} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-3">
            <Check size={14} className="mt-0.5 shrink-0 text-accent" />
            {d}
          </li>
        ))}
      </ul>
      <div className="mt-auto flex items-center justify-between pt-4 text-[11.5px] text-ink-3">
        {SYSTEMS_LABEL[kind.systems]}
        {(kind.id === 'phone' || kind.id === 'camera') && (
          <button
            type="button"
            onClick={() => {
              onClose();
              openSettings('cameras');
            }}
            className="flex items-center gap-1 text-accent hover:underline"
          >
            Camera setup <ArrowRight size={12} />
          </button>
        )}
      </div>
    </div>
  );
}
