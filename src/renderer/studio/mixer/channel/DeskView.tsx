import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, RefreshCw, Save, Settings2, Undo2 } from 'lucide-react';
import {
  PRESET_SCOPES,
  type PresetScope,
  type Processing,
} from '../../../../engine/audio/processingSchema';
import { channelProcessing } from '../../audio/channelProcessing';
import type { Channel } from '../../audio/mixerModel';
import { Button } from '../../components/Button';
import { Dropdown } from '../../components/Dropdown';
import { Segmented } from '../../components/Segmented';
import {
  deskChannelNames,
  deskStatus,
  readDesk,
  sendToDesk,
  undoDeskSend,
  useDeskUndo,
} from '../../lib/desk';
import { applyPreset, noteText, savePreset } from '../../lib/presets';
import { cn } from '../../lib/cn';
import { deskProfileOf, useDeskStore } from '../../state/desk';
import { usePresetsStore } from '../../state/presets';
import { useUiStore } from '../../state/ui';
import { setChannel } from './eqEdit';
import { ProcessingCurve } from './ProcessingCurve';
import { SCOPE_NAME } from '../../state/presets';

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      aria-label={title}
      className="surface-raised flex min-w-0 flex-col gap-2.5 rounded-xl p-3"
    >
      <h3 className="text-[12px] font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Desk (channel window): link this channel to a sound desk channel, read what the desk has on it
 * (apply it here, or keep it as a preset), and send this channel's processing, or a preset, to
 * the desk. Every send shows what will change first and can be undone.
 */
export function DeskView({ ch }: { ch: Channel }) {
  const enabled = useDeskStore((s) => s.enabled);
  const host = useDeskStore((s) => s.host);
  const profileId = useDeskStore((s) => s.profile);
  const custom = useDeskStore((s) => s.custom);
  const presets = usePresetsStore((s) => s.presets);
  const undo = useDeskUndo((s) => s);
  const openSettings = useUiStore((s) => s.openSettings);
  const [answering, setAnswering] = useState<boolean | null>(null);
  const [names, setNames] = useState<(string | null)[]>([]);
  const [read, setRead] = useState<{ name: string | null; processing: Processing } | null>(null);
  const [scope, setScope] = useState<PresetScope>('all');
  const [presetId, setPresetId] = useState('');
  const [busy, setBusy] = useState(false);
  const profile = deskProfileOf({ profile: profileId, custom });
  const ready = enabled && !!host && !!profile;

  const check = (): void => {
    setAnswering(null);
    void deskStatus().then(async (s) => {
      setAnswering(s?.answering ?? false);
      if (s?.answering) setNames(await deskChannelNames());
    });
  };
  useEffect(() => {
    if (!ready) return;
    let on = true;
    // Read through a function: the answer may come after the panel closed.
    const alive = (): boolean => on;
    void deskStatus().then(async (s) => {
      if (!alive()) return;
      setAnswering(s?.answering ?? false);
      if (s?.answering) {
        const list = await deskChannelNames();
        if (alive()) setNames(list);
      }
    });
    return () => {
      on = false;
    };
  }, [ready, host, profileId]);

  if (!ready)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[14px] font-semibold text-ink">No sound desk linked</p>
        <p className="max-w-md text-[12px] leading-snug text-ink-3">
          Link a digital desk in Settings › Audio › Sound desk to read its channels’ EQ here, and
          send this channel or a preset to it.
        </p>
        <Button variant="secondary" icon={Settings2} onClick={() => openSettings('audio')}>
          Open Settings › Audio
        </Button>
      </div>
    );

  const deskCh = ch.deskChannel;
  const run = async (job: () => Promise<unknown>): Promise<void> => {
    setBusy(true);
    try {
      await job();
    } finally {
      setBusy(false);
    }
  };
  const options = [
    { value: '0', label: 'Not linked' },
    ...Array.from({ length: profile.channels }, (_, i) => ({
      value: String(i + 1),
      label: names[i] ? `${i + 1} · ${names[i]}` : `Channel ${i + 1}`,
    })),
  ];
  const chosen = presets.find((p) => p.id === presetId) ?? presets[0] ?? null;
  const notify = useUiStore.getState().notify;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-y-auto">
      <div className="flex min-w-0 flex-col gap-3">
        <Card title="Desk link">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                answering ? 'bg-ok' : answering === false ? 'bg-live' : 'bg-press',
              )}
            />
            <span className="min-w-0 flex-1 truncate text-[11px] text-ink-2">
              {answering
                ? `${profile.name} at ${host} is answering.`
                : answering === false
                  ? `Nothing answers at ${host}. Check the address, the network and the desk type.`
                  : 'Checking the desk…'}
            </span>
            <Button size="sm" variant="ghost" icon={RefreshCw} onClick={check}>
              Check
            </Button>
          </div>
          <Dropdown<string>
            label="This channel on the desk"
            value={String(deskCh ?? 0)}
            onChange={(v) => setChannel(ch.id, { deskChannel: v === '0' ? null : Number(v) })}
            options={options}
          />
          {undo && (
            <Button size="sm" variant="ghost" icon={Undo2} onClick={() => void undoDeskSend()}>
              Put desk channel {undo.channel} back
            </Button>
          )}
        </Card>
        <Card title="Send to the desk">
          <Segmented<PresetScope>
            label="What to send"
            value={scope}
            onChange={setScope}
            options={PRESET_SCOPES.map((s) => ({ value: s, label: SCOPE_NAME[s] }))}
          />
          <Button
            variant="secondary"
            icon={ArrowUpFromLine}
            disabled={!deskCh || busy}
            onClick={() =>
              deskCh && void run(() => sendToDesk(deskCh, channelProcessing(ch, scope), ch.name))
            }
          >
            {deskCh ? `Send this channel to desk channel ${deskCh}` : 'Link a desk channel first'}
          </Button>
          {presets.length > 0 && (
            <div className="flex items-center gap-2">
              <Dropdown<string>
                label="Preset to send"
                value={chosen?.id ?? ''}
                onChange={setPresetId}
                options={presets.map((p) => ({ value: p.id, label: p.name }))}
                className="min-w-0 flex-1"
              />
              <Button
                variant="secondary"
                disabled={!deskCh || !chosen || busy}
                onClick={() =>
                  deskCh &&
                  chosen &&
                  void run(() => sendToDesk(deskCh, chosen.processing, chosen.name))
                }
              >
                Send preset
              </Button>
            </div>
          )}
        </Card>
      </div>
      <Card title="Read from the desk">
        <Button
          variant="secondary"
          icon={ArrowDownToLine}
          disabled={!deskCh || busy}
          onClick={() =>
            deskCh &&
            void run(async () => {
              const r = await readDesk(deskCh);
              if (r) setRead(r);
            })
          }
        >
          {deskCh ? `Read desk channel ${deskCh}` : 'Link a desk channel first'}
        </Button>
        {read && (
          <div className="flex flex-col gap-2.5">
            <ProcessingCurve processing={read.processing} width={300} height={110} />
            <span className="text-[11px] text-ink-2">
              {read.name ?? `Channel ${deskCh ?? 0}`}: {read.processing.filters.length} filters.
            </span>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={ch.locked}
                onClick={() => {
                  const notes = applyPreset(ch.id, read.processing);
                  if (notes.length)
                    notify({
                      tone: 'info',
                      title: 'Not everything went over exactly',
                      body: notes.map(noteText).join(' '),
                    });
                }}
              >
                Apply to this channel
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={Save}
                onClick={() =>
                  savePreset(
                    read.name ?? `Channel ${deskCh ?? 0}`,
                    read.processing.comp || read.processing.gate ? 'all' : 'eq',
                    read.processing,
                    `${profile.name} · channel ${deskCh ?? 0}`,
                  )
                }
              >
                Save as a preset
              </Button>
            </div>
          </div>
        )}
        <p className="text-[11px] leading-snug text-ink-3">
          {profile.note ?? `Profile: ${profile.name}.`}
        </p>
      </Card>
    </div>
  );
}
