import {
  AppWindow,
  Aperture,
  Blend,
  Camera,
  Film,
  Globe,
  Image,
  ImagePlus,
  Link2,
  Monitor,
  PhoneCall,
  Send,
  Smartphone,
  Type,
  UserRound,
  Users,
  Video,
} from 'lucide-react';
import { Button } from '../components/Button';
import { PlatformMark } from '../components/PlatformMark';
import type { PlatformId } from '../platforms/platforms';
import { SoonGrid, SoonPanel } from '../components/SoonPanel';
import { useStudioStore } from '../state/studio';
import { useUiStore } from '../state/ui';

/** Docks whose features are on the way (see features.ts). */

export function SourcesDock() {
  const openSettings = useUiStore((s) => s.openSettings);
  return (
    <SoonPanel feature="sources">
      <SoonGrid
        items={[
          { icon: Camera, label: 'Camera' },
          { icon: Monitor, label: 'Screen' },
          { icon: AppWindow, label: 'Window' },
          { icon: Image, label: 'Image' },
          { icon: Film, label: 'Video file' },
          { icon: Globe, label: 'Web page' },
          { icon: Type, label: 'Text' },
          { icon: UserRound, label: 'Guest' },
          { icon: Smartphone, label: 'Phone' },
        ]}
      />
      <Button
        size="sm"
        variant="ghost"
        icon={Smartphone}
        onClick={() => openSettings('cameras')}
        className="self-start"
      >
        Use your phone as a camera
      </Button>
    </SoonPanel>
  );
}

export function CameraFxDock() {
  return (
    <SoonPanel feature="background">
      <SoonGrid
        items={[
          { icon: Aperture, label: 'Blur' },
          { icon: Users, label: 'Remove' },
          { icon: ImagePlus, label: 'Replace' },
          { icon: Blend, label: 'Chroma key' },
        ]}
      />
    </SoonPanel>
  );
}

/** Ghost messages: how the unified feed will read, with each platform's mark. */
const GHOSTS = [
  { w: '72%', lines: 1 },
  { w: '88%', lines: 2 },
  { w: '54%', lines: 1 },
  { w: '80%', lines: 2 },
  { w: '62%', lines: 1 },
];

export function ChatDock() {
  const destinations = useStudioStore((s) => s.destinations);
  const marks: PlatformId[] = destinations.length
    ? destinations.map((d) => d.platform)
    : ['youtube', 'twitch', 'kick'];
  return (
    <SoonPanel feature="chat">
      <div className="surface-raised flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl">
        <ul aria-hidden className="flex flex-1 flex-col justify-end gap-3 overflow-hidden p-3">
          {GHOSTS.map((g, i) => (
            <li key={i} className="flex items-start gap-2.5 opacity-70">
              <PlatformMark
                platform={marks[i % marks.length] ?? 'youtube'}
                size={18}
                className="mt-0.5 rounded-full opacity-80"
              />
              <div className="flex flex-1 flex-col gap-1.5">
                <span className="h-2 w-16 rounded-full bg-white/[0.09]" />
                {Array.from({ length: g.lines }, (_, l) => (
                  <span
                    key={l}
                    className="h-2 rounded-full bg-white/[0.06]"
                    style={{ width: l === g.lines - 1 ? g.w : '100%' }}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 border-t border-line p-2">
          <div className="h-8 flex-1 rounded-[10px] border border-line bg-bg/60 px-3 text-[12.5px] leading-8 text-ink-3">
            Reply on every platform…
          </div>
          <div className="grid size-8 place-items-center rounded-[10px] bg-raised text-ink-3">
            <Send size={14} />
          </div>
        </div>
      </div>
    </SoonPanel>
  );
}

export function GuestsDock() {
  const steps = [
    { icon: Link2, text: 'Send your guest a link' },
    { icon: Video, text: 'They join from a browser or phone, no app to install' },
    { icon: PhoneCall, text: 'Accept the call and bring them on screen' },
  ];
  return (
    <SoonPanel feature="guests">
      <ol className="flex flex-col gap-2">
        {steps.map(({ icon: Icon, text }, i) => (
          <li
            key={text}
            className="flex items-center gap-3 rounded-xl border border-line bg-bg/40 px-3 py-2.5"
          >
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/[0.06] font-mono text-[11px] text-ink-2">
              {i + 1}
            </span>
            <span className="flex-1 text-xs text-ink-2">{text}</span>
            <Icon size={15} className="text-ink-3" />
          </li>
        ))}
      </ol>
      <p className="px-1 text-[11.5px] leading-relaxed text-ink-3">
        WhatsApp doesn’t let other apps answer its calls. To use a WhatsApp call, capture the
        WhatsApp window and its sound as a source; a guest link gives better picture and sound.
      </p>
    </SoonPanel>
  );
}
