import {
  BookOpen,
  Image,
  Info,
  Keyboard,
  Palette,
  Puzzle,
  Radio,
  ListChecks,
  Tv,
  Volume2,
  Webcam,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { cn } from '../lib/cn';
import { useUiStore, type SettingsSection } from '../state/ui';
import { DestinationsSection } from './DestinationsSection';
import { FeaturesSection } from './FeaturesSection';
import { GuideSection } from './GuideSection';
import { AudioSection } from './AudioSection';
import { BrandingSection } from './BrandingSection';
import { CamerasSection } from './CamerasSection';
import { PluginsSection } from './PluginsSection';
import { AboutSection, AppearanceSection, ShortcutsSection } from './OtherSections';
import { OutputSection } from './output/OutputSection';
import { SectionLabel } from '../components/SectionLabel';

const SECTIONS: Record<SettingsSection, { label: string; icon: LucideIcon; Page: ComponentType }> =
  {
    guide: { label: 'Guide', icon: BookOpen, Page: GuideSection },
    features: { label: 'Features', icon: ListChecks, Page: FeaturesSection },
    destinations: { label: 'Destinations', icon: Radio, Page: DestinationsSection },
    output: { label: 'Output', icon: Tv, Page: OutputSection },
    audio: { label: 'Audio', icon: Volume2, Page: AudioSection },
    cameras: { label: 'Cameras', icon: Webcam, Page: CamerasSection },
    plugins: { label: 'Plugins', icon: Puzzle, Page: PluginsSection },
    branding: { label: 'Logo & background', icon: Image, Page: BrandingSection },
    appearance: { label: 'Appearance', icon: Palette, Page: AppearanceSection },
    shortcuts: { label: 'Shortcuts', icon: Keyboard, Page: ShortcutsSection },
    about: { label: 'About', icon: Info, Page: AboutSection },
  };

/** The sections, grouped as people look for them. */
const GROUPS: { label: string; items: readonly SettingsSection[] }[] = [
  { label: 'Streaming', items: ['destinations', 'output', 'audio', 'cameras'] },
  { label: 'Studio', items: ['branding', 'appearance', 'shortcuts', 'plugins'] },
  { label: 'Help', items: ['guide', 'features', 'about'] },
];

export function SettingsPage() {
  const section = useUiStore((s) => s.section);
  const openSettings = useUiStore((s) => s.openSettings);
  const { Page } = SECTIONS[section];
  return (
    <div className="surface mr-2 mb-2 flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-(--radius-panel)">
      <nav
        aria-label="Settings"
        className="flex w-56 shrink-0 flex-col gap-5 border-r border-line px-3 py-5"
      >
        <div className="px-3 text-[15px] font-semibold tracking-tight">Settings</div>
        {GROUPS.map((g) => (
          <div key={g.label} className="flex flex-col gap-0.5">
            <SectionLabel as="div" className="mb-1 px-3">
              {g.label}
            </SectionLabel>
            {g.items.map((id) => {
              const { label, icon: Icon } = SECTIONS[id];
              const on = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={on ? 'page' : undefined}
                  onClick={() => openSettings(id)}
                  className={cn(
                    'flex h-8 items-center gap-2.5 rounded-[10px] px-3 text-[13px] font-medium transition',
                    on
                      ? 'bg-white/[0.07] text-ink shadow-(--edge)'
                      : 'text-ink-2 hover:bg-white/[0.035] hover:text-ink',
                  )}
                >
                  <Icon size={15} className={on ? 'text-accent' : 'text-ink-3'} />
                  {label}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <main key={section} className="animate-pop min-w-0 flex-1 overflow-y-auto px-10 pt-8 pb-16">
        <div className="mx-auto max-w-4xl">
          <Page />
        </div>
      </main>
    </div>
  );
}
