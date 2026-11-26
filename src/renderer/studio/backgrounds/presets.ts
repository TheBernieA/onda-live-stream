import northernLights from '../assets/backgrounds/northern-lights.jpg';
import alpineLake from '../assets/backgrounds/alpine-lake.jpg';
import autumnForest from '../assets/backgrounds/autumn-forest.jpg';
import dunes from '../assets/backgrounds/dunes.jpg';
import goldenMist from '../assets/backgrounds/golden-mist.jpg';
import alpenglow from '../assets/backgrounds/alpenglow.jpg';
import mountainDusk from '../assets/backgrounds/mountain-dusk.jpg';
import goldenHour from '../assets/backgrounds/golden-hour.jpg';
import aurora from '../assets/backgrounds/aurora.svg';
import neonGrid from '../assets/backgrounds/neon-grid.svg';
import ocean from '../assets/backgrounds/ocean.svg';
import paper from '../assets/backgrounds/paper.svg';
import studio from '../assets/backgrounds/studio.svg';
import sunset from '../assets/backgrounds/sunset.svg';

/**
 * Backgrounds that come with Onda (1920×1080, in assets/backgrounds): SVGs drawn for Onda, and
 * photos in the public domain or under CC0 (each one's source in assets/backgrounds/README.md). A
 * new one = a file there, its source in the README, and an entry here.
 */
export const BACKGROUND_PRESETS = [
  { id: 'aurora', name: 'Aurora', url: aurora },
  { id: 'studio', name: 'Studio', url: studio },
  { id: 'sunset', name: 'Sunset', url: sunset },
  { id: 'neon-grid', name: 'Neon grid', url: neonGrid },
  { id: 'ocean', name: 'Ocean', url: ocean },
  { id: 'paper', name: 'Paper', url: paper },
  { id: 'northern-lights', name: 'Northern lights', url: northernLights },
  { id: 'alpine-lake', name: 'Alpine lake', url: alpineLake },
  { id: 'autumn-forest', name: 'Autumn forest', url: autumnForest },
  { id: 'dunes', name: 'Dunes', url: dunes },
  { id: 'golden-mist', name: 'Golden mist', url: goldenMist },
  { id: 'alpenglow', name: 'Alpenglow', url: alpenglow },
  { id: 'mountain-dusk', name: 'Mountain dusk', url: mountainDusk },
  { id: 'golden-hour', name: 'Golden hour', url: goldenHour },
] as const;

export type PresetId = (typeof BACKGROUND_PRESETS)[number]['id'];
export const PRESET_IDS = BACKGROUND_PRESETS.map((p) => p.id) as [PresetId, ...PresetId[]];
