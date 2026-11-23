import {
  BookOpen,
  Info,
  Keyboard,
  Palette,
  Puzzle,
  Radio,
  Sparkles,
  Tv,
  Volume2,
  Webcam,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { cn } from '../lib/cn';
import { SETTINGS_SECTIONS, useUiStore, type SettingsSection } from '../state/ui';
import { DestinationsSection } from './DestinationsSection';
import { FeaturesSection } from './FeaturesSection';
import { GuideSection } from './GuideSection';
import { AudioSection } from './AudioSection';
import { CamerasSection } from './CamerasSection';
import { PluginsSection } from './PluginsSection';
import { AboutSection, AppearanceSection, ShortcutsSection } from './OtherSections';
import { OutputSection } from './output/OutputSection';

const SECTIONS: Record<SettingsSection, { label: string; icon: LucideIcon; Page: ComponentType }> =
  {
    guide: { label: 'Guide', icon: BookOpen, Page: GuideSection },
    features: { label: 'Features', icon: Sparkles, Page: FeaturesSection },
    destinations: { label: 'Destinations', icon: Radio, Page: DestinationsSection },
    output: { label: 'Output', icon: Tv, Page: OutputSection },
    audio: { label: 'Audio', icon: Volume2, Page: AudioSection },
    cameras: { label: 'Cameras', icon: Webcam, Page: CamerasSection },
    plugins: { label: 'Plugins', icon: Puzzle, Page: PluginsSection },
    appearance: { label: 'Appearance', icon: Palette, Page: AppearanceSection },
    shortcuts: { label: 'Shortcuts', icon: Keyboard, Page: ShortcutsSection },
    about: { label: 'About', icon: Info, Page: AboutSection },
  };

export function SettingsPage() {
  const section = useUiStore((s) => s.section);
  const openSettings = useUiStore((s) => s.openSettings);
  const { Page } = SECTIONS[section];
  return (
    <div className="flex min-h-0 flex-1">
      <nav aria-label="Settings" className="flex w-56 shrink-0 flex-col gap-0.5 px-3 pt-4">
        {SETTINGS_SECTIONS.map((id) => {
          const { label, icon: Icon } = SECTIONS[id];
          return (
            <button
              key={id}
              type="button"
              aria-current={section === id ? 'page' : undefined}
              onClick={() => openSettings(id)}
              className={cn(
                'flex h-9 items-center gap-2.5 rounded-xl px-3 text-[13px] font-medium transition',
                section === id
                  ? 'bg-raised text-ink shadow-[inset_0_0_0_1px_var(--color-line)]'
                  : 'text-ink-3 hover:bg-white/[0.03] hover:text-ink',
              )}
            >
              <Icon size={16} className={section === id ? 'text-accent' : ''} />
              {label}
            </button>
          );
        })}
      </nav>
      <main key={section} className="animate-pop min-w-0 flex-1 overflow-y-auto px-10 pt-6 pb-16">
        <div className="mx-auto max-w-4xl">
          <Page />
        </div>
      </main>
    </div>
  );
}
