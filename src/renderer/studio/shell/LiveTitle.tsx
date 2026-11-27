import { useEffect, useState } from 'react';
import { Captions, Check, ImagePlus, LogIn, TriangleAlert, Upload, X } from 'lucide-react';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { PlatformMark } from '../components/PlatformMark';
import { SectionLabel } from '../components/SectionLabel';
import { Segmented } from '../components/Segmented';
import { Switch } from '../components/Switch';
import {
  mediaUrl,
  type BroadcastLatency,
  type BroadcastPrivacy,
  type LiveInfoResult,
} from '../contract';
import { cn } from '../lib/cn';
import { PLATFORMS, tightestLimit, titleFits, titleLength } from '../platforms/platforms';
import { useStreamKeysStore } from '../state/streamKeys';
import { useLiveInfoStore } from '../state/liveInfo';
import { useMediaItems, useMediaStore } from '../state/media';
import { useSessionStore } from '../state/session';
import { useStudioStore, type Destination } from '../state/studio';
import { useUiStore } from '../state/ui';

/** YouTube's description limit (the longest any platform takes). */
const DESCRIPTION_MAX = 5000;

/**
 * The stream's information, set once for every channel (as in PRISM): the title chip in the top
 * bar opens it. Title, description and thumbnail; each channel takes what its platform allows.
 */
export function LiveTitle() {
  const title = useStudioStore((s) => s.title);
  const thumbnailId = useStudioStore((s) => s.thumbnailId);
  const destinations = useStudioStore((s) => s.destinations);
  const [open, setOpen] = useState(false);
  const platforms = destinations
    .filter((d) => d.enabled && d.syncTitle && PLATFORMS[d.platform].hasTitle)
    .map((d) => d.platform);
  const over = titleFits(title, platforms).some((f) => f.over);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={title ? `Stream info: ${title}` : 'Add stream info'}
        data-tip="Title, description and thumbnail, for every channel"
        className={cn(
          'no-drag flex h-8 max-w-[clamp(140px,22vw,300px)] min-w-0 items-center gap-2 rounded-lg border px-2.5 text-[12.5px] transition',
          over
            ? 'border-warn/60'
            : 'border-line bg-white/[0.03] hover:border-line-strong hover:bg-white/[0.06]',
        )}
      >
        {thumbnailId ? (
          <img
            src={mediaUrl(thumbnailId)}
            alt=""
            className="aspect-video h-4.5 shrink-0 rounded-[3px] object-cover"
          />
        ) : (
          <Captions size={15} className={cn('shrink-0', over ? 'text-warn' : 'text-ink-3')} />
        )}
        <span className={cn('truncate', title ? 'font-medium text-ink' : 'text-ink-3')}>
          {title || 'Add stream info'}
        </span>
      </button>
      {open && <StreamInfoDialog onClose={() => setOpen(false)} />}
    </>
  );
}

const LATENCY_OPTIONS: { value: BroadcastLatency; label: string }[] = [
  { value: 'normal', label: 'Normal (15–30 s)' },
  { value: 'low', label: 'Low (~5–10 s)' },
  { value: 'ultraLow', label: 'Ultra low (2–5 s)' },
];

const PRIVACY_OPTIONS: { value: BroadcastPrivacy; label: string }[] = [
  { value: 'public', label: 'Public' },
  { value: 'unlisted', label: 'Unlisted' },
  { value: 'private', label: 'Private' },
];

function StreamInfoDialog({ onClose }: { onClose: () => void }) {
  const title = useStudioStore((s) => s.title);
  const setTitle = useStudioStore((s) => s.setTitle);
  const description = useStudioStore((s) => s.description);
  const setDescription = useStudioStore((s) => s.setDescription);
  const destinations = useStudioStore((s) => s.destinations);
  const enabled = destinations.filter((d) => d.enabled);
  const synced = enabled.filter((d) => d.syncTitle && PLATFORMS[d.platform].hasTitle);
  const limit = tightestLimit(synced.map((d) => d.platform));
  const length = titleLength(title);
  const titleOver = limit !== undefined && length > limit;
  const descLength = titleLength(description);
  const privacy = useStudioStore((s) => s.privacy);
  const setPrivacy = useStudioStore((s) => s.setPrivacy);
  const latency = useStudioStore((s) => s.latency);
  const setLatency = useStudioStore((s) => s.setLatency);
  const hasYouTube = enabled.some((d) => d.platform === 'youtube');

  const applying = useLiveInfoStore((s) => s.applying);
  const results = useLiveInfoStore((s) => s.results);
  const apply = useLiveInfoStore((s) => s.apply);
  const live = useSessionStore((s) => s.status?.streaming ?? false);
  const canApply = synced.some((d) => PLATFORMS[d.platform].info.signIn === 'youtube');

  return (
    <Modal
      title="Stream info"
      subtitle="Set it once: every channel that can take it gets it."
      onClose={onClose}
      width="w-[780px]"
      footer={
        <>
          <span className="flex-1 text-xs text-ink-3">
            {live ? 'You’re live: apply changes now.' : 'Applied by itself when you go live.'}
          </span>
          <Button
            disabled={!canApply || applying}
            onClick={() => void apply(false)}
            data-tip={canApply ? undefined : 'Connect a YouTube channel to apply from Onda'}
          >
            {applying ? 'Applying…' : 'Apply now'}
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-[260px_1fr] gap-5">
        <Thumbnail />
        <div className="flex min-w-0 flex-col gap-4">
          <Field
            label="Title"
            count={limit !== undefined ? `${length}/${limit}` : undefined}
            over={titleOver}
          >
            <input
              autoFocus
              value={title}
              maxLength={500}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What’s your stream about?"
              aria-label="Title"
              className={cn(
                'h-9 w-full rounded-lg border bg-bg/70 px-3 text-[13.5px] font-medium outline-none placeholder:font-normal placeholder:text-ink-3 focus:border-accent/60',
                titleOver ? 'border-warn/60' : 'border-line',
              )}
            />
          </Field>
          {hasYouTube && (
            <Field label="Who can watch on YouTube">
              <Segmented
                label="Who can watch on YouTube"
                value={privacy}
                options={PRIVACY_OPTIONS}
                onChange={setPrivacy}
              />
              <p className="mt-1.5 text-[11.5px] text-ink-3">
                When your stream key has no YouTube event, Onda creates one as you go live, with
                this title and description.
              </p>
            </Field>
          )}
          {hasYouTube && (
            <Field label="How far behind live viewers are">
              <Segmented
                label="How far behind live viewers are"
                value={latency}
                options={LATENCY_OPTIONS}
                onChange={setLatency}
              />
              <p className="mt-1.5 text-[11.5px] text-ink-3">
                Lower feels more live (chat answers sooner); Normal buffers least for viewers on
                weak connections. For events Onda creates.
              </p>
            </Field>
          )}
          <Field label="Description" count={`${descLength}/${DESCRIPTION_MAX}`}>
            <textarea
              value={description}
              maxLength={DESCRIPTION_MAX}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What viewers will see under the stream: links, schedule, socials…"
              aria-label="Description"
              rows={6}
              className="w-full resize-none rounded-lg border border-line bg-bg/70 px-3 py-2 text-[13px] leading-relaxed outline-none placeholder:text-ink-3 focus:border-accent/60"
            />
          </Field>
        </div>
      </div>

      <section className="mt-5">
        <SectionLabel className="mb-2">Channels</SectionLabel>
        {enabled.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong px-3 py-3 text-xs text-ink-3">
            Turn on a channel and its title, description and thumbnail come from here.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {enabled.map((d) => (
              <ChannelRow key={d.id} d={d} results={results} onConnect={onClose} />
            ))}
          </ul>
        )}
      </section>
    </Modal>
  );
}

function Field({
  label,
  count,
  over,
  children,
}: {
  label: string;
  count?: string | undefined;
  over?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between text-xs font-medium text-ink-2">
        {label}
        {count && (
          <span
            className={cn(
              'font-mono text-[10.5px] tabular-nums',
              over ? 'text-warn' : 'text-ink-3',
            )}
          >
            {count}
          </span>
        )}
      </span>
      {children}
    </label>
  );
}

/** The 16:9 thumbnail: a picture from Media, or a new one; YouTube shows it at 1280×720. */
function Thumbnail() {
  const thumbnailId = useStudioStore((s) => s.thumbnailId);
  const setThumbnail = useStudioStore((s) => s.setThumbnail);
  const pictures = useMediaItems().filter((m) => m.kind === 'image');
  const pick = useMediaStore((s) => s.pick);
  const [choosing, setChoosing] = useState(false);

  const upload = async (): Promise<void> => {
    const added = (await pick()).find((m) => m.kind === 'image');
    if (added) {
      setThumbnail(added.id);
      setChoosing(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-ink-2">Thumbnail</span>
      <button
        type="button"
        onClick={() => setChoosing((c) => !c)}
        className={cn(
          'group relative aspect-video overflow-hidden rounded-lg border transition',
          thumbnailId ? 'border-line' : 'border-dashed border-line-strong hover:border-accent/60',
        )}
      >
        {thumbnailId ? (
          <>
            <img src={mediaUrl(thumbnailId)} alt="" className="size-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-[11px] text-ink opacity-0 transition group-hover:opacity-100">
              Change
            </span>
          </>
        ) : (
          <span className="flex size-full flex-col items-center justify-center gap-1 text-ink-3">
            <ImagePlus size={18} />
            <span className="text-[11.5px]">Add a thumbnail</span>
            <span className="text-[10.5px]">16:9 · 1280×720 is best</span>
          </span>
        )}
      </button>
      {thumbnailId && (
        <button
          type="button"
          onClick={() => setThumbnail(null)}
          className="flex items-center gap-1 self-start text-[11px] text-ink-3 hover:text-live"
        >
          <X size={11} /> Remove
        </button>
      )}
      {choosing && (
        <div className="flex flex-col gap-2 rounded-lg border border-line bg-raised p-2">
          {pictures.length > 0 && (
            <ul className="grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto">
              {pictures.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    aria-label={m.name}
                    data-tip={m.name}
                    onClick={() => {
                      setThumbnail(m.id);
                      setChoosing(false);
                    }}
                    className={cn(
                      'block aspect-video w-full overflow-hidden rounded-md ring-1',
                      m.id === thumbnailId
                        ? 'ring-2 ring-accent'
                        : 'ring-line hover:ring-line-strong',
                    )}
                  >
                    <img src={mediaUrl(m.id)} alt="" className="size-full object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button size="sm" icon={Upload} onClick={() => void upload()}>
            Upload a picture
          </Button>
        </div>
      )}
    </div>
  );
}

/** One channel: what it takes, whether Onda can set it there, its switch, and the last result. */
function ChannelRow({
  d,
  results,
  onConnect,
}: {
  d: Destination;
  results: LiveInfoResult[] | null;
  onConnect: () => void;
}) {
  const update = useStudioStore((s) => s.updateDestination);
  const openDestination = useUiStore((s) => s.openDestinationDialog);
  const keyChannel = useStreamKeysStore((s) => s.channels[d.id]);
  const identify = useStreamKeysStore((s) => s.identify);
  useEffect(() => {
    void identify([d.id]);
  }, [d.id, identify]);
  const info = PLATFORMS[d.platform];
  const parts = [
    info.hasTitle && 'Title',
    info.info.description && 'Description',
    info.info.thumbnail && 'Thumbnail',
  ].filter(Boolean);
  const signIn = info.info.signIn;
  const channel = keyChannel?.state === 'channel' ? keyChannel : null;
  const connected = signIn === 'youtube' && channel !== null;
  // This destination's channel's outcome (one without a channel: nothing could be applied).
  const result =
    results?.find((r) => channel && r.channelId === channel.id) ??
    results?.find((r) => r.platform === signIn && r.channelId === undefined);

  const status = !info.hasTitle ? (
    <span className="text-ink-3">Custom servers have no stream info</span>
  ) : signIn === 'youtube' && !connected ? (
    <button
      type="button"
      onClick={() => {
        onConnect();
        openDestination({ id: d.id });
      }}
      className="flex items-center gap-1 text-accent hover:underline"
    >
      <LogIn size={12} />
      {keyChannel?.state === 'other'
        ? 'The key’s channel isn’t connected: connect it to apply'
        : 'Connect YouTube to apply'}
    </button>
  ) : signIn !== 'youtube' ? (
    <span className="text-ink-3">{info.name} sign-in is coming: set it there for now</span>
  ) : result ? (
    <ResultLine result={result} />
  ) : (
    <span className="text-ink-3">Ready: {channel?.name}</span>
  );

  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <PlatformMark platform={d.platform} size={26} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-[13px] font-medium">{d.name}</span>
          {parts.length > 0 && <span className="text-[11px] text-ink-3">{parts.join(' · ')}</span>}
        </div>
        <div className="text-[11.5px]">{status}</div>
      </div>
      {info.hasTitle && (
        <Switch
          size="sm"
          checked={d.syncTitle}
          label={`Use this stream info on ${d.name}`}
          onChange={(syncTitle) => update(d.id, { syncTitle })}
        />
      )}
    </li>
  );
}

function ResultLine({ result }: { result: LiveInfoResult }) {
  if (result.state === 'applied')
    return (
      <span className="flex items-center gap-1 text-ok">
        <Check size={12} /> Updated: {result.applied.join(', ')}
      </span>
    );
  if (result.state === 'partly')
    return (
      <span className="flex items-center gap-1 text-warn">
        <TriangleAlert size={12} /> Updated {result.applied.join(', ')}. {result.reason}
      </span>
    );
  return (
    <span className={result.state === 'noBroadcast' ? 'text-ink-3' : 'text-live'}>
      {result.reason ?? 'Not applied'}
    </span>
  );
}
