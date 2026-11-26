import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Bookmark,
  Captions,
  Columns2,
  GripVertical,
  Image,
  Images,
  Layers,
  Radio,
  SlidersHorizontal,
  Tv,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '../components/Button';
import { StatusBadge } from '../components/Badge';
import { STATUS_LABEL, type FeatureStatus } from '../features';
import { useUiStore, type SettingsSection } from '../state/ui';
import { PageHeader } from './parts';

interface Step {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: { label: string; to: SettingsSection | 'studio' };
}

const STEPS: Step[] = [
  {
    icon: Radio,
    title: 'Add where you stream',
    body: 'YouTube, Twitch, Facebook, Kick, any RTMP server or a direct SRT link. Turn each on or off before you go live; Onda streams to all of them at once.',
    action: { label: 'Destinations', to: 'destinations' },
  },
  {
    icon: Captions,
    title: 'Write your live title once',
    body: 'Type it in the bar at the top of the studio. Onda shows if it’s too long for any platform and sends it to every one you choose.',
    action: { label: 'Open studio', to: 'studio' },
  },
  {
    icon: Image,
    title: 'Put your logo on the picture',
    body: 'Click Logo above the preview (or Settings › Logo & background) and add a PNG or SVG. Pick a corner, or drag it anywhere on the preview: it snaps to corners and edges.',
  },
  {
    icon: AudioLines,
    title: 'Set up your sound',
    body: 'Each input has a fader, mute (M), solo (headphones) and buses: M is the stream, A your headphones, B the guests’ return. Add microphones and desktop audio in Settings › Audio.',
    action: { label: 'Audio', to: 'audio' },
  },
  {
    icon: SlidersHorizontal,
    title: 'Shape each voice',
    body: 'The sliders button on a mixer row opens its channel window. EQ: drag a point over the live sound (Alt-drag or the scroll wheel for its width, Shift for fine steps, double-click to add or reset; arrows, [ ] and Delete work on the selected point); Bypass compares. Dynamics has the gate and compressor. Float the window or dock it as the Channel panel.',
  },
  {
    icon: Bookmark,
    title: 'Keep presets, link your desk',
    body: 'Presets saves a channel’s EQ or whole sound to use on any channel, and imports or exports files (Equalizer APO and REW EQs too). With a digital desk on your network (X32/M32, X Air, or any OSC desk with a profile), link it in Settings › Audio › Sound desk, then use the channel window’s Desk tab to read a desk channel or send one to it; every send can be undone.',
    action: { label: 'Sound desk', to: 'audio' },
  },
  {
    icon: Tv,
    title: 'Pick your quality',
    body: 'Auto suits most computers. Light keeps older laptops smooth; Quality sends 1080p. Switch Output to Advanced to choose the encoder, rate control, keyframes, preset, profile, B-frames and audio encoder yourself.',
    action: { label: 'Output', to: 'output' },
  },
  {
    icon: Layers,
    title: 'Build scenes from sources',
    body: 'In the Sources panel, click + to see every source: cameras, screens, media, and Onda’s overlays like chat, clocks and stickers. Each shows what it does; they’re arriving soon.',
  },
  {
    icon: Images,
    title: 'Bring your media and text',
    body: 'Media on the rail keeps your videos, music and pictures: preview one or send it live, then drag it, pin it to a corner and resize it. Music plays in the background. Text has lower thirds, tickers and titles you can edit as you go.',
  },
  {
    icon: Columns2,
    title: 'Prepare in Preview, send to Live',
    body: 'Onda opens in studio mode. Click a scene to prepare it in Preview while Live keeps showing, then press the arrow above the pictures to send it live, as a cut or a fade. Changes stay in Preview until you send them.',
  },
  {
    icon: GripVertical,
    title: 'Make the studio yours',
    body: 'Drag any panel by its header to the right or along the bottom; the picture keeps the rest. Drag the edges to resize, double-click a header to collapse it, show or hide Chat and Guests from the left rail, and use Panels to reset.',
  },
];

const LEGEND: Record<FeatureStatus, string> = {
  available: 'Works now.',
  preview: 'Designed and usable in the studio; it reaches your stream when the engine connects.',
  soon: 'On the way.',
};

/** Setting up an EQ for a voice, for someone who never has. */
const EQ_STEPS: string[] = [
  'Get the level right first: Input › Trim until your normal voice sits around the middle of the meter, peaking well below the top. EQ is for tone, not loudness.',
  'Low cut: switch it on at about 80 Hz (up to 100–120 Hz for speech). Raise it until your voice starts to sound thin, then back off a little. It takes out rumble, desk bumps, handling noise and air conditioning.',
  'Muddy or boxy? Find it first: drag a point up about 8 dB, make it narrow, and sweep it slowly between 200 and 500 Hz. Where it sounds worst, stop, and pull that point down 2–4 dB instead.',
  'Hard to understand? A wide, gentle boost of 1–3 dB between 2 and 5 kHz brings words forward. Go easy: too much sounds harsh.',
  'Harsh, or sharp esses? A small cut between 5 and 8 kHz, found the same way as in step 3.',
  'Compare with Bypass at the same loudness, listening on headphones (the mixer’s Listen). Cut narrow, boost wide, move a few dB at a time. When it sounds right, stop.',
  'Save it as a preset (Presets tab) so you can start from it next time, or on another mic.',
];

const EQ_LEARN_MORE = 'https://audient.com/tutorial/how-to-eq-vocals/';

export function GuideSection() {
  const openSettings = useUiStore((s) => s.openSettings);
  const openStudio = useUiStore((s) => s.openStudio);
  return (
    <>
      <div className="relative mb-8 overflow-hidden rounded-3xl border border-line-strong bg-panel p-8">
        <div className="bg-accent absolute -top-24 -right-16 size-72 rounded-full opacity-25 blur-3xl" />
        <div className="relative">
          <div className="text-xs font-medium text-ink-3">Welcome to Onda</div>
          <h1 className="mt-2 max-w-lg text-3xl font-semibold tracking-tight">
            Go live everywhere, look great, stay live.
          </h1>
          <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-ink-2">
            Onda streams from your graphics card with about a fifth of a second of added delay, and
            keeps going through weak uploads and dropped connections. Here’s how to get set up.
          </p>
        </div>
      </div>
      <PageHeader title="Getting started" />
      <ol className="mb-10 grid gap-3 md:grid-cols-2">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-col rounded-2xl surface p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-raised">
                <s.icon size={17} />
              </span>
              <span className="font-mono text-xs text-ink-3">{String(i + 1).padStart(2, '0')}</span>
            </div>
            <h3 className="mt-3 text-[14px] font-semibold">{s.title}</h3>
            <p className="mt-1 flex-1 text-[12.5px] leading-relaxed text-ink-3">{s.body}</p>
            {s.action && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-3 self-start"
                onClick={() => {
                  const to = s.action?.to;
                  if (to === 'studio') openStudio();
                  else if (to) openSettings(to);
                }}
              >
                {s.action.label} <ArrowRight size={13} />
              </Button>
            )}
          </li>
        ))}
      </ol>
      <PageHeader title="Set up an EQ for your voice" />
      <section className="mb-10 rounded-2xl surface p-5">
        <p className="text-[12.5px] leading-relaxed text-ink-2">
          Never used an EQ? Open a mic’s channel window (the sliders button on its mixer row) and
          go through these in order. Every voice, mic and room is different: the numbers are
          starting points, and your ears decide.
        </p>
        <ol className="mt-4 flex flex-col gap-2.5">
          {EQ_STEPS.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="mt-px font-mono text-xs text-ink-3">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="text-[12.5px] leading-relaxed text-ink-3">{step}</span>
            </li>
          ))}
        </ol>
        <a
          href={EQ_LEARN_MORE}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-medium text-ink hover:underline"
        >
          Learn more: How to EQ vocals (Audient) <ArrowUpRight size={13} />
        </a>
      </section>
      <PageHeader title="What the badges mean" />
      <ul className="flex flex-col gap-2">
        {(Object.keys(LEGEND) as FeatureStatus[]).map((st) => (
          <li key={st} className="flex items-center gap-3 text-[13px] text-ink-2">
            <span className="w-24">
              <StatusBadge status={st} />
            </span>
            <span className="sr-only">{STATUS_LABEL[st]}:</span>
            {LEGEND[st]}
          </li>
        ))}
      </ul>
    </>
  );
}
