import type { Drawer } from '../state/ui';
import {
  AppWindow,
  AudioWaveform,
  Captions,
  Clock,
  Film,
  Gamepad2,
  Globe,
  Image,
  Images,
  ListMusic,
  MessageSquareText,
  Mic,
  Monitor,
  Network,
  Palette,
  Scan,
  Share2,
  Smartphone,
  Speaker,
  Sticker,
  Trophy,
  Type,
  UserRound,
  Volume2,
  Wallpaper,
  Webcam,
  type LucideIcon,
} from 'lucide-react';
import type { SettingsSection } from '../state/ui';

/**
 * Every kind of source a scene can hold (Sources › Add source). Those with `opens` or `settings`
 * work now, the rest are on their way; the list is here so the picker, the guide and the
 * features page describe the same things.
 */
export interface SourceKind {
  id: string;
  name: string;
  icon: LucideIcon;
  /** One line for the list's details pane. */
  summary: string;
  /** What it's good for and what it needs, as short points. */
  details: readonly string[];
  /** Which systems can have it ('both' for macOS and Windows). */
  systems: 'both' | 'windows' | 'macos';
  /** Available now, from this side panel (the rest are on their way). */
  opens?: Drawer;
  /** Available now, set up in this Settings page instead (sound inputs are mixer channels). */
  settings?: SettingsSection;
}

/** Works now: from a side panel or a Settings page. */
export const isAvailable = (k: SourceKind): boolean => Boolean(k.opens ?? k.settings);

export interface SourceGroup {
  label: string;
  kinds: readonly SourceKind[];
}

/** Every kind, by where it comes from (the definitions; the picker groups them below). */
const KINDS_BY_ORIGIN: readonly SourceGroup[] = [
  {
    label: 'Capture',
    kinds: [
      {
        id: 'camera',
        name: 'Camera / capture card',
        icon: Webcam,
        summary: 'A webcam, a camera through a capture card, or a phone that shows up as a camera.',
        details: [
          'Resolution and frame rate per device',
          'Continuity Camera and Windows connected cameras work here',
        ],
        systems: 'both',
        opens: 'cameras',
      },
      {
        id: 'audio-input',
        name: 'Microphone / audio input',
        icon: Mic,
        summary: 'A microphone or audio interface, as its own mixer input.',
        details: [
          'Gets the mixer’s EQ, compressor, gate and noise suppression',
          'Up to four in Settings › Audio',
        ],
        systems: 'both',
        settings: 'audio',
      },
      {
        id: 'desktop-audio',
        name: 'Desktop audio',
        icon: Volume2,
        summary: 'Everything this computer plays: games, music, calls.',
        details: [
          'Its own mixer channel: switch it on in Settings › Audio',
          'macOS 14.2 or later (asks once for System Audio Recording); Windows: loopback',
          'Onda’s own sound is left out, so media isn’t heard twice',
        ],
        systems: 'both',
        settings: 'audio',
      },
      {
        id: 'app-audio',
        name: 'App audio',
        icon: Speaker,
        summary: 'The sound of one app only, so notifications and other apps stay off the stream.',
        details: ['Pick the app from a list', 'Its own fader in the mixer'],
        systems: 'both',
      },
      {
        id: 'screen',
        name: 'Screen',
        icon: Monitor,
        summary: 'A whole display, as you see it.',
        details: ['Choose which display', 'Show or hide the mouse pointer'],
        systems: 'both',
      },
      {
        id: 'screen-region',
        name: 'Screen region',
        icon: Scan,
        summary: 'Part of a display: drag a box around what to show.',
        details: ['Follows the box, whatever window is under it'],
        systems: 'both',
      },
      {
        id: 'window',
        name: 'Window',
        icon: AppWindow,
        summary: 'One app’s window, even when other windows cover it.',
        details: ['Keeps following the window when it moves'],
        systems: 'both',
      },
      {
        id: 'game',
        name: 'Game',
        icon: Gamepad2,
        summary: 'A full-screen game, captured straight from the graphics card.',
        details: ['Lowest overhead for games', 'On macOS, use Window or Screen'],
        systems: 'windows',
      },
      {
        id: 'ndi',
        name: 'NDI source',
        icon: Network,
        summary: 'Video and sound from another app or computer on your network over NDI.',
        details: ['Needs NDI Tools installed', 'Onda can also send its own output over NDI'],
        systems: 'both',
      },
      {
        id: 'texture-share',
        name: 'Spout / Syphon',
        icon: Share2,
        summary: 'Frames shared directly by another app on this computer, with no copying.',
        details: ['Spout on Windows, Syphon on macOS', 'Made for VTuber, VJ and 3D apps'],
        systems: 'both',
      },
    ],
  },
  {
    label: 'Media',
    kinds: [
      {
        id: 'video',
        name: 'Video / music',
        opens: 'media',
        icon: Film,
        summary: 'A video or audio file: intros, clips, background music. Add yours in Media.',
        details: ['Loop, restart when shown, or play once', 'Its sound joins the mixer'],
        systems: 'both',
      },
      {
        id: 'image',
        name: 'Image',
        opens: 'media',
        icon: Image,
        summary: 'A picture or graphic: frames, banners, a still background.',
        details: ['PNG with transparency for overlays'],
        systems: 'both',
      },
      {
        id: 'slideshow',
        name: 'Image slideshow',
        icon: Images,
        summary: 'Several images in turn, with a transition between them.',
        details: ['Set the time per image and the order'],
        systems: 'both',
      },
      {
        id: 'web',
        name: 'Web page',
        icon: Globe,
        summary:
          'Any web page or overlay URL: alerts, goals and widgets from your overlay service.',
        details: ['Works with URLs made for OBS browser sources', 'Runs isolated from Onda'],
        systems: 'both',
      },
      {
        id: 'text',
        name: 'Text',
        opens: 'text',
        icon: Type,
        summary:
          'Your own words on the picture, in any colour: titles, lower thirds, scrolling text.',
        details: [
          'Edit it as you go, on the picture',
          'Reading from a file another app updates: soon',
        ],
        systems: 'both',
      },
      {
        id: 'color',
        name: 'Colour panel',
        icon: Palette,
        summary: 'A solid colour or gradient, behind or over everything else.',
        details: ['Handy as a backdrop or a tint'],
        systems: 'both',
      },
    ],
  },
  {
    label: 'Onda',
    kinds: [
      {
        id: 'phone',
        name: 'Phone camera',
        icon: Smartphone,
        summary: 'Your phone as a camera: scan a QR code, no app to install.',
        details: [
          'Front or back camera, over your Wi-Fi',
          'Settings › Cameras has the other ways to connect',
        ],
        systems: 'both',
      },
      {
        id: 'guest',
        name: 'Guest',
        icon: UserRound,
        summary: 'Someone joining your stream from a link, on video and sound.',
        details: ['They join from a browser or phone', 'Their sound gets a clean return (bus B)'],
        systems: 'both',
      },
      {
        id: 'chat-overlay',
        name: 'Chat overlay',
        icon: MessageSquareText,
        summary: 'Comments from every platform, drawn on the stream.',
        details: ['Styles to match your look', 'Shows which platform each comment came from'],
        systems: 'both',
      },
      {
        id: 'text-template',
        name: 'Text templates',
        opens: 'text',
        icon: Captions,
        summary: 'Ready-made titles, lower thirds and captions, animated in and out.',
        details: ['Change the words, keep the design'],
        systems: 'both',
      },
      {
        id: 'stickers',
        name: 'Stickers and GIFs',
        icon: Sticker,
        summary: 'Animated stickers and GIFs to drop on the picture.',
        details: ['Search a library, place and resize'],
        systems: 'both',
      },
      {
        id: 'playlist',
        name: 'Music playlist',
        icon: ListMusic,
        summary: 'Background music from your files, with now-playing on screen.',
        details: ['Shuffle, crossfade and ducking under your voice'],
        systems: 'both',
      },
      {
        id: 'visualizer',
        name: 'Audio visualizer',
        icon: AudioWaveform,
        summary: 'Bars or waves that move with your sound.',
        details: [
          'Follows the master or any mixer input',
          'Bars, mirrored bars, a wave or a ring, in any colour',
        ],
        systems: 'both',
        opens: 'visualizer',
      },
      {
        id: 'background-template',
        name: 'Background templates',
        icon: Wallpaper,
        summary: 'Designed backgrounds and frames for your scenes.',
        details: ['Moving or still, in your accent colours'],
        systems: 'both',
      },
      {
        id: 'clock',
        name: 'Clock and timer',
        icon: Clock,
        summary: 'The time, a countdown (“Starting in 5:00”) or a stopwatch.',
        details: ['Can switch scene when a countdown ends'],
        systems: 'both',
      },
      {
        id: 'goals',
        name: 'Viewers and goals',
        icon: Trophy,
        summary: 'Live viewer count and follower or like goals, from every platform.',
        details: ['Needs platform sign-in'],
        systems: 'both',
      },
    ],
  },
];

export const SOURCE_KINDS: readonly SourceKind[] = KINDS_BY_ORIGIN.flatMap((g) => g.kinds);

/** Each kind in a few words, under its name on the picker's cards. */
export const TAGLINE: Readonly<Record<string, string>> = {
  camera: 'Webcam · capture card',
  phone: 'Your phone as a camera',
  guest: 'Someone joining remotely',
  ndi: 'From your network',
  'texture-share': 'From another app',
  screen: 'Full screen',
  'screen-region': 'Part of the screen',
  window: 'One app’s window',
  game: 'Game capture',
  web: 'A web page',
  'audio-input': 'Mic · audio interface',
  'desktop-audio': 'The computer’s sound',
  'app-audio': 'One app’s sound',
  playlist: 'Music, one after another',
  visualizer: 'Bars that move to the sound',
  video: 'A video or music file',
  image: 'A picture file',
  slideshow: 'Pictures in turn',
  color: 'A solid colour',
  'background-template': 'Ready-made backgrounds',
  text: 'Your own words',
  'text-template': 'Lower thirds · tickers',
  stickers: 'Stickers · GIFs',
  'chat-overlay': 'Chat on the picture',
  clock: 'Time · countdown',
  goals: 'Viewers · goals',
};

/** The picker's groups: by what a source is, not where it comes from. */
const GROUPING: readonly { label: string; ids: readonly string[] }[] = [
  { label: 'Camera · Video', ids: ['camera', 'phone', 'guest', 'ndi', 'texture-share'] },
  { label: 'Screen · Window', ids: ['screen', 'screen-region', 'window', 'game', 'web'] },
  {
    label: 'Audio · Music',
    ids: ['audio-input', 'desktop-audio', 'app-audio', 'playlist', 'visualizer'],
  },
  {
    label: 'Image · Video playback',
    ids: ['video', 'image', 'slideshow', 'color', 'background-template'],
  },
  {
    label: 'Text · Graphics',
    ids: ['text', 'text-template', 'stickers', 'chat-overlay', 'clock', 'goals'],
  },
];

export const SOURCE_GROUPS: readonly SourceGroup[] = GROUPING.map((g) => ({
  label: g.label,
  kinds: g.ids.flatMap((id) => SOURCE_KINDS.filter((k) => k.id === id)),
}));

export const SYSTEMS_LABEL: Record<SourceKind['systems'], string> = {
  both: 'macOS and Windows',
  windows: 'Windows',
  macos: 'macOS',
};
