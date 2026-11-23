import { Link2, PhoneCall, Video } from 'lucide-react';
import { SoonPanel } from '../components/SoonPanel';

/** Guests: on its way (see features.ts). */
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
