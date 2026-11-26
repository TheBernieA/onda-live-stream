import northernLights from '../assets/backgrounds/northern-lights.jpg';
import alpineLake from '../assets/backgrounds/alpine-lake.jpg';
import autumnForest from '../assets/backgrounds/autumn-forest.jpg';
import dunes from '../assets/backgrounds/dunes.jpg';
import goldenMist from '../assets/backgrounds/golden-mist.jpg';
import alpenglow from '../assets/backgrounds/alpenglow.jpg';
import mountainDusk from '../assets/backgrounds/mountain-dusk.jpg';
import goldenHour from '../assets/backgrounds/golden-hour.jpg';
import roomLiving from '../assets/backgrounds/room-living.jpg';
import roomSofa from '../assets/backgrounds/room-sofa.jpg';
import roomLounge from '../assets/backgrounds/room-lounge.jpg';
import roomOffice from '../assets/backgrounds/room-office.jpg';
import roomBookshelf from '../assets/backgrounds/room-bookshelf.jpg';
import roomBrick from '../assets/backgrounds/room-brick.jpg';
import roomWood from '../assets/backgrounds/room-wood.jpg';
import roomDining from '../assets/backgrounds/room-dining.jpg';
import roomVintage from '../assets/backgrounds/room-vintage.jpg';
import aurora from '../assets/backgrounds/aurora.svg';
import neonGrid from '../assets/backgrounds/neon-grid.svg';
import ocean from '../assets/backgrounds/ocean.svg';
import paper from '../assets/backgrounds/paper.svg';
import studio from '../assets/backgrounds/studio.svg';
import sunset from '../assets/backgrounds/sunset.svg';

/**
 * Backgrounds that come with Onda (1920×1080, in assets/backgrounds): SVGs drawn for Onda, and
 * photos (rooms to put behind you with a green screen, and scenery) in the public domain or under CC0 (each one's source in assets/backgrounds/README.md). A
 * new one = a file there, its source in the README, and an entry here.
 */
export const BACKGROUND_PRESETS = [
  { id: 'room-living', name: 'Living room', url: roomLiving, group: 'rooms' },
  { id: 'room-sofa', name: 'Sofa wall', url: roomSofa, group: 'rooms' },
  { id: 'room-lounge', name: 'Lounge', url: roomLounge, group: 'rooms' },
  { id: 'room-office', name: 'Minimal office', url: roomOffice, group: 'rooms' },
  { id: 'room-bookshelf', name: 'Bookshelf', url: roomBookshelf, group: 'rooms' },
  { id: 'room-brick', name: 'Brick loft', url: roomBrick, group: 'rooms' },
  { id: 'room-wood', name: 'Wood panels', url: roomWood, group: 'rooms' },
  { id: 'room-dining', name: 'Dining room', url: roomDining, group: 'rooms' },
  { id: 'room-vintage', name: 'Vintage corner', url: roomVintage, group: 'rooms' },
  { id: 'aurora', name: 'Aurora', url: aurora, group: 'graphics' },
  { id: 'studio', name: 'Studio', url: studio, group: 'graphics' },
  { id: 'sunset', name: 'Sunset', url: sunset, group: 'graphics' },
  { id: 'neon-grid', name: 'Neon grid', url: neonGrid, group: 'graphics' },
  { id: 'ocean', name: 'Ocean', url: ocean, group: 'graphics' },
  { id: 'paper', name: 'Paper', url: paper, group: 'graphics' },
  { id: 'northern-lights', name: 'Northern lights', url: northernLights, group: 'scenery' },
  { id: 'alpine-lake', name: 'Alpine lake', url: alpineLake, group: 'scenery' },
  { id: 'autumn-forest', name: 'Autumn forest', url: autumnForest, group: 'scenery' },
  { id: 'dunes', name: 'Dunes', url: dunes, group: 'scenery' },
  { id: 'golden-mist', name: 'Golden mist', url: goldenMist, group: 'scenery' },
  { id: 'alpenglow', name: 'Alpenglow', url: alpenglow, group: 'scenery' },
  { id: 'mountain-dusk', name: 'Mountain dusk', url: mountainDusk, group: 'scenery' },
  { id: 'golden-hour', name: 'Golden hour', url: goldenHour, group: 'scenery' },
] as const;

/** How the picker groups them: rooms (behind you, with a green screen), scenery, graphics. */
export const PRESET_GROUPS = [
  { id: 'rooms', name: 'Rooms' },
  { id: 'scenery', name: 'Scenery' },
  { id: 'graphics', name: 'Graphics' },
] as const;

export type PresetId = (typeof BACKGROUND_PRESETS)[number]['id'];
export const PRESET_IDS = BACKGROUND_PRESETS.map((p) => p.id) as [PresetId, ...PresetId[]];
