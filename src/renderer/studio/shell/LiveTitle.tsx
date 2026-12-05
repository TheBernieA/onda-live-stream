import { StackedField, TextArea, TextInput } from '../components/Field';
import { useEffect, useState } from 'react';
import {
  Captions,
  Check,
  ExternalLink,
  ImagePlus,
  Images,
  LogIn,
  TriangleAlert,
  X,
} from 'lucide-react';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { PlatformMark } from '../components/PlatformMark';
import { SectionLabel } from '../components/SectionLabel';
import { Switch } from '../components/Switch';
import { mediaUrl, type LiveInfoResult } from '../contract';
import { cn } from '../lib/cn';
import { PLATFORMS, tightestLimit, titleFits, titleLength } from '../platforms/platforms';
import { useStreamKeysStore } from '../state/streamKeys';
import { useAccountsStore } from '../state/accounts';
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

  const applying = useLiveInfoStore((s) => s.applying);
  const results = useLiveInfoStore((s) => s.results);
  const apply = useLiveInfoStore((s) => s.apply);
  const live = useSessionStore((s) => s.status?.streaming ?? false);
  // YouTube channels, and Facebook destinations going live on a Page, can take it from here.
  const facebookPage = synced.some((d) => d.platform === 'facebook' && !!d.page);
  const canApply = synced.some(
    (d) =>
      PLATFORMS[d.platform].info.signIn === 'youtube' || (d.platform === 'facebook' && !!d.page),
  );

  return (
    <Modal
      title="Stream info"
      subtitle="Set it once: every channel that can take it gets it."
      onClose={onClose}
      width="w-[780px]"
      footer={
        <>
          <span className="flex-1 text-xs text-ink-3">
            {live
              ? 'You’re live: apply changes now.'
              : facebookPage
                ? 'Applied by itself when you go live. Apply now to check it on Facebook first, as an unpublished draft.'
                : 'Applied by itself when you go live.'}
          </span>
          <Button
            disabled={!canApply || applying}
            onClick={() => void apply(false)}
            data-tip={
              canApply ? undefined : 'Connect YouTube or Facebook (with a Page) to apply from Onda'
            }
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
          <StackedField
            label="Title"
            aside={limit !== undefined ? `${length}/${limit}` : undefined}
            asideWarn={titleOver}
          >
            <TextInput
              autoFocus
              value={title}
              maxLength={500}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What’s your stream about?"
              aria-label="Title"
              className={cn(
                'w-full font-medium placeholder:font-normal',
                titleOver && '!border-warn/60',
              )}
            />
          </StackedField>
          <StackedField label="Description" aside={`${descLength}/${DESCRIPTION_MAX}`}>
            <TextArea
              value={description}
              maxLength={DESCRIPTION_MAX}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What viewers will see under the stream: links, schedule, socials…"
              aria-label="Description"
              rows={6}
              className="leading-relaxed"
            />
          </StackedField>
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

/**
 * The 16:9 thumbnail: clicking the box picks a picture from the computer (added to Media);
 * pictures already in Media are one click away under it. YouTube shows it at 1280×720.
 */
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
        onClick={() => void upload()}
        aria-label={thumbnailId ? 'Change the thumbnail' : 'Add a thumbnail'}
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
      <div className="flex items-center gap-3">
        {pictures.length > 0 && (
          <button
            type="button"
            onClick={() => setChoosing((c) => !c)}
            aria-expanded={choosing}
            className="flex items-center gap-1 text-[11px] text-accent hover:underline"
          >
            <Images size={11} /> {choosing ? 'Hide Media' : 'Choose from Media'}
          </button>
        )}
        {thumbnailId && (
          <button
            type="button"
            onClick={() => setThumbnail(null)}
            className="flex items-center gap-1 text-[11px] text-ink-3 hover:text-live"
          >
            <X size={11} /> Remove
          </button>
        )}
      </div>
      {choosing && pictures.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-line bg-raised p-2">
          {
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
          }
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
  // Facebook goes through the Page the destination goes live on (a pasted key has none).
  const page = d.platform === 'facebook' ? (d.page ?? null) : null;
  const facebookSignedIn = useAccountsStore((s) => (s.accounts.facebook?.length ?? 0) > 0);
  const keySaved = useStreamKeysStore((s) => s.saved[d.id] === true);
  // This destination's channel's outcome (one without a channel: nothing could be applied).
  const result = page
    ? results?.find((r) => r.platform === 'facebook' && r.channelId === page.id)
    : (results?.find((r) => channel && r.channelId === channel.id) ??
      results?.find((r) => r.platform === signIn && r.channelId === undefined));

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
  ) : signIn === 'facebook' && !page && keySaved ? (
    // A pasted key reaches Facebook's server, not the live video: Onda can't set its details.
    <span className="text-ink-3">
      Streams with a stream key, so set these in{' '}
      <a
        href="https://www.facebook.com/live/producer"
        target="_blank"
        rel="noreferrer"
        className="text-accent hover:underline"
      >
        Facebook Live Producer
      </a>
      , or pick its Page to apply here
    </span>
  ) : signIn === 'facebook' && !page ? (
    <button
      type="button"
      onClick={() => {
        onConnect();
        openDestination({ id: d.id });
      }}
      className="flex items-center gap-1 text-accent hover:underline"
    >
      <LogIn size={12} />
      {facebookSignedIn ? 'Pick the Page it goes live on to apply' : 'Connect Facebook to apply'}
    </button>
  ) : signIn === 'facebook' && page ? (
    result ? (
      <ResultLine result={result} />
    ) : (
      <span className="text-ink-3">Ready: {page.name}</span>
    )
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
  if (result.draft && (result.state === 'applied' || result.state === 'partly'))
    return (
      <span
        className={cn(
          'flex items-center gap-1',
          result.state === 'applied' ? 'text-ok' : 'text-warn',
        )}
      >
        {result.state === 'applied' ? <Check size={12} /> : <TriangleAlert size={12} />}
        Draft on Facebook (unpublished, only Page admins see it): {result.applied.join(', ')}
        {result.state === 'partly' && `. ${result.reason ?? ''}`}
        {result.draft.link && (
          <a
            href={result.draft.link}
            target="_blank"
            rel="noreferrer"
            className="ml-1 inline-flex items-center gap-0.5 text-accent hover:underline"
          >
            Check it on Facebook <ExternalLink size={11} />
          </a>
        )}
      </span>
    );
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
