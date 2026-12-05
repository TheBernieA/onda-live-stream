import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Eye, EyeOff, KeyRound, Lock, Trash } from 'lucide-react';
import { Button } from '../components/Button';
import { StackedField, SwitchRow, TextInput } from '../components/Field';
import { Segmented } from '../components/Segmented';
import { Dropdown } from '../components/Dropdown';
import { Modal } from '../components/Modal';
import { PlatformMark } from '../components/PlatformMark';
import { forgetStreamKey, removeDestination } from '../state/deletions';
import { useStreamKeysStore } from '../state/streamKeys';
import { useStudioStore, type Destination } from '../state/studio';
import { useUiStore, type DestinationDialog as DialogState } from '../state/ui';
import {
  ACCOUNT_PLATFORMS,
  type AccountPlatform,
  type BroadcastLatency,
  type BroadcastPrivacy,
} from '../contract';
import { useAccountsStore, useChannels } from '../state/accounts';
import { AccountConnect } from './AccountConnect';
import { KeyChannelLine, type PickedKey } from './ChannelKeys';
import { ChannelPanels } from './ChannelPanels';
import { checkDestination, isDefaultName } from './destinationForm';
import { PLATFORM_IDS, PLATFORMS, type PlatformId } from './platforms';

/** The destination popup, wherever it's opened from (top bar, settings). */
export function DestinationDialog() {
  const state = useUiStore((s) => s.destinationDialog);
  const close = useUiStore((s) => s.closeDestinationDialog);
  const editing = useStudioStore((s) =>
    state && 'id' in state ? s.destinations.find((d) => d.id === state.id) : undefined,
  );
  if (!state) return null;
  // Remounted per destination or platform, so the form starts fresh each time.
  const key = editing?.id ?? ('platform' in state ? (state.platform ?? 'choose') : 'choose');
  return <DialogBody key={key} state={state} editing={editing} onClose={close} />;
}

function DialogBody({
  state,
  editing,
  onClose,
}: {
  state: DialogState;
  editing: Destination | undefined;
  onClose: () => void;
}) {
  const [platform, setPlatform] = useState<PlatformId | null>(
    editing?.platform ?? ('platform' in state ? (state.platform ?? null) : null),
  );
  if (!platform) {
    return (
      <Modal
        title="Add a destination"
        subtitle="Where should this stream go? You can stream to up to 8 at once."
        onClose={onClose}
      >
        <div className="grid grid-cols-2 gap-2">
          {PLATFORM_IDS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPlatform(p)}
              className="flex items-center gap-3 rounded-2xl surface p-3.5 text-left transition hover:border-line-strong hover:bg-raised"
            >
              <PlatformMark platform={p} size={34} />
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold">{PLATFORMS[p].name}</span>
                <span className="block truncate text-[11.5px] text-ink-3">
                  {PLATFORMS[p].blurb}
                </span>
              </span>
            </button>
          ))}
        </div>
      </Modal>
    );
  }
  return (
    <DestinationFormView
      platform={platform}
      editing={editing}
      onBack={
        editing || ('platform' in state && state.platform) ? undefined : () => setPlatform(null)
      }
      onClose={onClose}
    />
  );
}

function DestinationFormView({
  platform,
  editing,
  onBack,
  onClose,
}: {
  platform: PlatformId;
  editing: Destination | undefined;
  onBack: (() => void) | undefined;
  onClose: () => void;
}) {
  const info = PLATFORMS[platform];
  const add = useStudioStore((s) => s.addDestination);
  const update = useStudioStore((s) => s.updateDestination);
  const sameKind = useStudioStore(
    (s) => s.destinations.filter((d) => d.platform === platform).length,
  );
  const hasKey = useStreamKeysStore((s) => (editing ? (s.saved[editing.id] ?? false) : false));
  // Which channel key the saved key is (shown as chosen in the picker).
  const inUse = useStreamKeysStore((s) => (editing ? s.channels[editing.id] : undefined));
  const identify = useStreamKeysStore((s) => s.identify);
  const current =
    inUse?.state === 'channel' && inUse.streamId
      ? { channelId: inUse.id, streamId: inUse.streamId }
      : null;
  const saveKey = useStreamKeysStore((s) => s.save);
  const takeChannelKey = useStreamKeysStore((s) => s.takeChannelKey);
  const refresh = useStreamKeysStore((s) => s.refresh);
  const youtubeChannels = useChannels('youtube');
  // Keys picked from a connected channel: YouTube's. Facebook picks a Page instead (below).
  const channels = platform === 'youtube' ? youtubeChannels : [];
  const facebookPages = useAccountsStore((s) => s.facebookPages);
  const [page, setPage] = useState<Destination['page'] | null>(editing?.page ?? null);
  const notify = useUiStore((s) => s.notify);

  const [name, setName] = useState(
    editing?.name ?? (sameKind ? `${info.name} ${sameKind + 1}` : info.name),
  );
  const [server, setServer] = useState(editing?.url || (info.defaultServer ?? ''));
  const [key, setKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [syncTitle, setSyncTitle] = useState(editing?.syncTitle ?? info.hasTitle);
  const [privacy, setPrivacy] = useState<BroadcastPrivacy>(editing?.privacy ?? 'public');
  const [latency, setLatency] = useState<BroadcastLatency>(editing?.latency ?? 'low');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  /** A key picked from a connected channel instead of pasted. */
  const [picked, setPicked] = useState<PickedKey | null>(null);

  const pick = (p: PickedKey | null): void => {
    // The name follows the channel while it's the platform's or a channel's own name (never a
    // name the creator typed).
    const channelName =
      picked?.channelName ?? (inUse?.state === 'channel' ? inUse.name : undefined);
    setPicked(p);
    if (!p) return;
    setKey('');
    if (isDefaultName(name, info.name) || name === channelName) setName(p.channelName);
  };

  useEffect(() => {
    if (!editing) return;
    void refresh([editing.id]);
    void identify([editing.id]);
  }, [editing, refresh, identify]);

  const choosePage = (id: string): void => {
    const p = facebookPages.find((x) => x.id === id);
    const next = p ? { id: p.id, name: p.name } : null;
    setPage(next);
    if (next && isDefaultName(name, info.name)) setName(next.name);
  };
  // A Facebook Page brings its own stream address at go-live: no key needed.
  const usesPage = platform === 'facebook' && page !== null;

  const checked = checkDestination(
    { platform, name, server, key },
    hasKey || picked !== null || usesPage,
  );
  const problems = tried ? checked.problems : {};
  const usesKey = info.server !== 'address';

  const submit = async (): Promise<void> => {
    setTried(true);
    if (Object.keys(checked.problems).length) return;
    setSaving(true);
    const fields = {
      name: name.trim(),
      url: checked.server,
      syncTitle: info.hasTitle && syncTitle,
      privacy,
      latency,
      ...(platform === 'facebook' ? { page: page ?? undefined } : {}),
    };
    const id = editing ? editing.id : add({ platform, ...fields });
    if (editing) update(editing.id, fields);
    const keySaved = picked
      ? await takeChannelKey(id, picked.channelId, picked.streamId)
      : checked.key === null || (await saveKey(id, checked.key));
    // A pasted key's channel, once main has matched it: the destination takes its name.
    const found = useStreamKeysStore.getState().channels[id];
    if (!picked && found?.state === 'channel' && isDefaultName(fields.name, info.name))
      update(id, { name: found.name });
    setSaving(false);
    setKey('');
    if (!keySaved) {
      notify({
        tone: 'error',
        title: 'Stream key not saved',
        body: picked
          ? `Onda couldn’t get the key from ${picked.channelName}. Check your connection and try again, or paste the key.`
          : 'Secure storage isn’t available on this computer. The destination was saved without its key.',
      });
    }
    onClose();
  };

  return (
    <Modal
      title={
        <span className="flex items-center gap-3">
          <PlatformMark platform={platform} size={30} />
          {editing ? `Edit ${editing.name}` : `Add ${info.name}`}
        </span>
      }
      onClose={onClose}
      footer={
        <>
          {onBack && (
            <Button variant="ghost" icon={ArrowLeft} onClick={onBack}>
              Back
            </Button>
          )}
          {editing && (
            <Button
              variant="danger"
              icon={Trash}
              onClick={() =>
                void removeDestination(editing.id).then(() => {
                  // Closed only if it went (the creator may say no).
                  const left = useStudioStore.getState().destinations;
                  if (!left.some((d) => d.id === editing.id)) onClose();
                })
              }
            >
              Remove
            </Button>
          )}
          <span className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={saving}>
            {editing ? 'Save' : 'Add destination'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {isAccountPlatform(platform) && (
          // YouTube's channels each have their panel below (with Disconnect): here only connecting.
          <AccountConnect platform={platform} listed={platform !== 'youtube'} />
        )}

        <StackedField label="Name" error={problems.name}>
          {(id) => (
            <TextInput
              id={id}
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              className="w-full"
            />
          )}
        </StackedField>

        {info.server === 'fixed' ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-line bg-bg/50 px-3 py-2.5 text-xs text-ink-3">
            <Lock size={14} className="text-ok" />
            Onda connects to {info.name}’s secure server (RTMPS) for you.
          </div>
        ) : (
          <StackedField
            label={info.server === 'address' ? 'Receiver address' : 'Server'}
            hint={
              info.server === 'address'
                ? 'The computer or decoder you run: srt://host:port or udp://host:port.'
                : info.server === 'prefilled'
                  ? `${info.name}’s usual server. Change it only if ${info.name} tells you to.`
                  : `Each ${info.name} account has its own: copy the “Stream URL”.`
            }
            error={problems.server}
          >
            {(id) => (
              <TextInput
                id={id}
                value={server}
                onChange={(e) => setServer(e.target.value)}
                placeholder={info.server === 'address' ? 'srt://192.168.1.20:9000' : 'rtmps://…'}
                spellCheck={false}
                className="w-full font-mono text-[12px]"
              />
            )}
          </StackedField>
        )}

        {platform === 'facebook' && facebookPages.length > 0 && (
          <StackedField
            label="Go live on"
            hint={
              usesPage
                ? 'Onda makes the live video on this Page when you go live, with your live title and description. No stream key needed.'
                : 'Pick a Page, or paste a stream key below (for your profile or a group).'
            }
          >
            {() => (
              <Dropdown
                label="Go live on"
                value={page?.id ?? ''}
                onChange={choosePage}
                className="w-full"
                options={[
                  ...facebookPages.map((p) => ({ value: p.id, label: p.name, hint: 'Page' })),
                  { value: '', label: 'A stream key I paste', hint: 'Profile or group' },
                ]}
              />
            )}
          </StackedField>
        )}

        {usesKey && channels.length > 0 && (
          <ChannelPanels
            destinationId={editing?.id ?? null}
            picked={picked}
            onPick={pick}
            current={current}
            autoPick={!(editing && hasKey)}
          />
        )}

        {usesKey && (
          <StackedField
            label={
              channels.length > 0 || (platform === 'facebook' && facebookPages.length > 0)
                ? 'Or paste a stream key'
                : 'Stream key'
            }
            hint={
              picked
                ? `Using ${picked.channelName}’s key. Onda fetches and saves it; you won’t need to copy it.`
                : usesPage
                  ? `Not needed while it goes live on ${page?.name ?? 'the Page'}: Onda makes the live video. Paste a key to stream with it instead (a profile, a group, or a Page Onda can’t go live on yet).`
                  : editing && hasKey
                    ? 'A key is saved. Leave this empty to keep it.'
                    : 'Pasting the whole stream address works too: Onda keeps just the key, and finds its channel.'
            }
            error={problems.key}
          >
            {(id) => (
              <div className="relative">
                <TextInput
                  id={id}
                  type={showKey ? 'text' : 'password'}
                  value={key}
                  onChange={(e) => {
                    setKey(e.target.value);
                    if (e.target.value) {
                      setPicked(null);
                      // A pasted key is what it streams with: not the Page as well.
                      setPage(null);
                    }
                  }}
                  placeholder={editing && hasKey ? '••••••••••••••••' : 'Paste your stream key'}
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full pr-10 font-mono text-[12px]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Hide key' : 'Show key'}
                  className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-ink-3 hover:text-ink"
                >
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            )}
          </StackedField>
        )}

        {usesKey && editing && hasKey && !picked && !key && platform === 'youtube' && (
          <KeyChannelLine id={editing.id} />
        )}

        {usesKey && (
          <div className="flex items-start gap-2.5 rounded-xl bg-accent/[0.07] px-3 py-2.5 text-xs leading-relaxed text-ink-2">
            <KeyRound size={14} className="mt-0.5 shrink-0 text-accent" />
            <span className="flex-1">
              Saved encrypted in your system’s keychain, never in a file or a log, so you set it
              once.
              {info.keyPage && (
                <>
                  {' '}
                  Find it in{' '}
                  <a
                    href={info.keyPage.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-accent hover:underline"
                  >
                    {info.keyPage.label}
                    <ArrowUpRight size={12} />
                  </a>
                  .
                </>
              )}
            </span>
            {editing && hasKey && (
              <button
                type="button"
                onClick={() => void forgetStreamKey(editing.id)}
                className="shrink-0 text-ink-3 hover:text-live"
              >
                Forget key
              </button>
            )}
          </div>
        )}

        {platform === 'youtube' && (
          <div className="flex flex-col gap-3 rounded-xl border border-line p-3.5">
            <div>
              <div className="text-[13px] font-medium">When Onda creates the live event</div>
              <div className="text-xs text-ink-3">
                If no YouTube event uses this key when you go live, Onda creates one with these. An
                event you scheduled in YouTube Studio keeps its own.
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-2">Who can watch</span>
              <Segmented
                label="Who can watch"
                value={privacy}
                options={PRIVACY_OPTIONS}
                onChange={setPrivacy}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-2">
                How far behind live viewers are
              </span>
              <Segmented
                label="How far behind live viewers are"
                value={latency}
                options={LATENCY_OPTIONS}
                onChange={setLatency}
              />
              <span className="text-xs text-ink-3">{LATENCY_HINT[latency]}</span>
            </div>
          </div>
        )}

        {info.hasTitle && (
          <SwitchRow
            boxed
            label="Use the live title"
            hint="Send the title from the top bar to this channel."
            checked={syncTitle}
            onChange={setSyncTitle}
          />
        )}
        {/* Enter submits. */}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

const PRIVACY_OPTIONS: { value: BroadcastPrivacy; label: string }[] = [
  { value: 'public', label: 'Public' },
  { value: 'unlisted', label: 'Unlisted' },
  { value: 'private', label: 'Private' },
];

const LATENCY_OPTIONS: { value: BroadcastLatency; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
  { value: 'ultraLow', label: 'Ultra low' },
];

const LATENCY_HINT: Record<BroadcastLatency, string> = {
  normal: '15–30 s behind. Smoothest for viewers on slow connections.',
  low: 'About 5–10 s behind. A good balance for most streams.',
  ultraLow:
    '2–5 s behind: chat feels live. Viewers on slow connections may pause more; no live captions.',
};

const isAccountPlatform = (p: PlatformId): p is AccountPlatform & PlatformId =>
  (ACCOUNT_PLATFORMS as readonly string[]).includes(p);
