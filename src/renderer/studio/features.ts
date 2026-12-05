import {
  AudioLines,
  AudioWaveform,
  Captions,
  Clapperboard,
  EyeOff,
  Columns2,
  Gauge,
  Image,
  Images,
  Keyboard,
  LayoutDashboard,
  LogIn,
  Mic,
  MessagesSquare,
  Palette,
  Puzzle,
  PhoneCall,
  Radio,
  Repeat,
  ScreenShare,
  SlidersHorizontal,
  Smartphone,
  Wallpaper,
  Sticker,
  Tv,
  Type,
  type LucideIcon,
  ScanFace,
} from 'lucide-react';

/**
 * Every feature Onda has or is building, and how far along it is. The Features page, the guide
 * and "Soon" badges all read from here, so a feature's status is changed in one place.
 *
 * - available: works now.
 * - preview: usable, with parts still to come (said in its description).
 * - soon: on the way.
 */
export type FeatureStatus = 'available' | 'preview' | 'soon';

export interface Feature {
  title: string;
  description: string;
  icon: LucideIcon;
  status: FeatureStatus;
}

export const FEATURES = {
  workspace: {
    title: 'Dockable workspace',
    description:
      'Drag any panel by its header to the right or along the bottom; reorder, collapse, hide and resize. Chat and Guests show or hide from the rail. Your layout is remembered.',
    icon: LayoutDashboard,
    status: 'available',
  },
  appearance: {
    title: 'Accent themes',
    description: 'Pick the colour that runs through the studio.',
    icon: Palette,
    status: 'available',
  },
  title: {
    title: 'Stream info, every platform',
    description:
      'Title, description and thumbnail, set once from the top bar. Onda checks each platform’s limits and puts them on your YouTube broadcast as you go live (Twitch, Facebook and Kick follow with their sign-ins).',
    icon: Captions,
    status: 'available',
  },
  logo: {
    title: 'Logo and watermark',
    description:
      'Upload your logo, pin it to any corner or drag it anywhere on the picture, and set its size and opacity.',
    icon: Image,
    status: 'available',
  },
  mixer: {
    title: 'Pro audio mixer',
    description:
      'Every microphone and the Media channel with trim, sync delay, noise gate, noise suppression, a 6-band parametric EQ with low and high cuts (12/24/48 dB/oct) and compressor, then fader and pan, into the master with its limiter: what you set is what viewers hear. Live meters on every strip; lock a strip, or the whole mixer, against accidental changes; Listen puts bus A (or the soloed channels) in your headphones. Each channel opens a channel window (floating, or docked as the Channel panel): an EQ graph to drag over a live spectrum, dynamics with the compressor’s curve and gain reduction, saved presets (import and export, also Equalizer APO / REW EQs), and a sound desk link: read a digital desk’s channel and send presets to it (X32/M32 and X Air built in, any OSC desk with a profile file). Desktop audio: everything your computer plays (macOS 14.2+ asks once for System Audio Recording). Coming: the guest bus.',
    icon: AudioLines,
    status: 'available',
  },
  encoding: {
    title: 'Advanced output settings',
    description:
      'Simple or Advanced output: pick the video encoder (Onda tests which work on this computer), resolution, frame rate, bitrate, rate control (CBR, VBR, constant quality), keyframe interval, preset, profile, B-frames, look-ahead, psycho-visual tuning, and the AAC encoder and bitrate.',
    icon: SlidersHorizontal,
    status: 'available',
  },
  audioDevices: {
    title: 'Audio devices and meters',
    description:
      'Up to four microphones or audio interfaces, each a mixer input; live levels with sample or true peak meters and your choice of decay; a monitoring device with a test sound.',
    icon: Mic,
    status: 'available',
  },
  scenes: {
    title: 'Scenes',
    description: 'Build scenes for each moment of your show and switch between them.',
    icon: Clapperboard,
    status: 'available',
  },
  multistream: {
    title: 'Multistream',
    description:
      'YouTube, Twitch, Facebook, Kick, any RTMP(S) server and direct SRT links at once, each with its own status.',
    icon: Radio,
    status: 'available',
  },
  accounts: {
    title: 'Connect your channels',
    description:
      'Sign in to YouTube or Facebook from a destination, in your browser; Onda keeps the access in your system’s keychain and never sees your password. YouTube gives Onda its chat, stream info, and viewers and likes while you’re live; on Facebook, pick a Page and Onda makes the live video, so there’s no key to copy, and brings its comments, viewers and reactions. Twitch and Kick next.',
    icon: LogIn,
    status: 'preview',
  },
  cover: {
    title: 'Cover',
    description:
      'One press (or ⌘⇧B) hides Live behind a picture of yours or Onda’s, with a title, an optional “Back in” countdown and music that fades in and out; microphones can go quiet while covered. Preview keeps working underneath.',
    icon: EyeOff,
    status: 'available',
  },
  golive: {
    title: 'Go live and record',
    description:
      'Go live to every channel at once (YouTube, Twitch, Facebook, Kick, any RTMP(S) server, SRT/UDP links), record to Movies › Onda, or both. What Live shows and the mixer’s levels are what goes out; Onda restarts the encoder by itself if it stops, and keeps recording in parts.',
    icon: Tv,
    status: 'available',
  },
  studioMode: {
    title: 'Preview / Live (studio mode)',
    description:
      'Onda opens in studio mode: prepare the next scene in Preview while Live keeps showing, then send it live with the arrow, as a cut or a fade. Changes stay in Preview until sent. Scenes show PREVIEW and LIVE badges; turn it off from the preview header.',
    icon: Columns2,
    status: 'available',
  },
  phoneCamera: {
    title: 'Phone as a camera',
    description:
      'Continuity Camera (iPhone and Mac) and Windows connected cameras appear in the Cameras panel like any camera; Onda’s own phone link (scan a QR code, any phone, over Wi-Fi) is coming.',
    icon: Smartphone,
    status: 'available',
  },
  plugins: {
    title: 'Plugins and OBS compatibility',
    description:
      'Browser overlays and widgets, obs-websocket remote control, OBS scene collection import, LUTs and sandboxed Onda plugins. Native OBS plugins can’t run outside OBS.',
    icon: Puzzle,
    status: 'soon',
  },
  sources: {
    title: 'Cameras, screens and media',
    description:
      'Cameras and capture cards (Cameras panel: pick one, its quality and mirroring), video, music and pictures, and text work now, and microphones and desktop audio are mixer channels (Settings › Audio). On the way: app audio, screens, screen regions, windows, games (Windows), NDI, Spout and Syphon, slideshows, web pages and colour panels. Sources › + shows them all.',
    icon: ScreenShare,
    status: 'available',
  },
  media: {
    title: 'Media library',
    description:
      'Keep your videos, music and pictures in Media (rail). Preview a clip or picture or send it straight live, in a box you can drag anywhere, pin to a corner and resize; music plays in the background with loop and volume.',
    icon: Images,
    status: 'available',
  },
  text: {
    title: 'Text and lower thirds',
    description:
      'Text (rail): your own custom text (any font, colour, weight, alignment and look: shadow, outline, box or pill), plus news lower thirds, name and role, a news ticker and scrolling text with adjustable speed, title cards and a Be right back card. Each comes on and goes off with a motion (fade, rise, slide, wipe, pop). Use fonts installed on your computer, and save a look as a style to reuse. Edit as you go; move and resize on the picture.',
    icon: Type,
    status: 'available',
  },
  followMe: {
    title: 'Follow me',
    description:
      'Select a camera on the picture and switch Follow me on: it keeps you framed as you move (Close, Waist or Full), gliding like a camera operator. It looks for you in the studio only; the stream just shows the framing, so it costs the stream nothing.',
    icon: ScanFace,
    status: 'available',
  },
  visualizer: {
    title: 'Audio visualizer',
    description:
      'Sources › Add source › Audio visualizer: bars, mirrored bars, a wave or a ring that move with the master or any mixer input, in any colour, with its own bar count and sensitivity. Move and resize it on the picture like any source.',
    icon: AudioWaveform,
    status: 'available',
  },
  widgets: {
    title: 'Overlays and widgets',
    description:
      'Chat overlay, stickers and GIFs, music playlist, background templates, clock and countdown, viewer count and goals, and your phone as a camera.',
    icon: Sticker,
    status: 'soon',
  },
  chat: {
    title: 'Unified chat',
    description:
      'Your live chat in the Chat panel: YouTube’s (with Super Chats, new members and moderator deletions) and the comments on your Facebook Page’s live video, with replies from Onda to both (on Facebook, as the Page). Twitch and Kick next, then a chat overlay on the picture.',
    icon: MessagesSquare,
    status: 'available',
  },
  guests: {
    title: 'Guests and calls',
    description:
      'Invite a guest with a link: they join from their browser or phone, video and audio, with a clean mix-minus return.',
    icon: PhoneCall,
    status: 'soon',
  },
  background: {
    title: 'Green screen and backgrounds',
    description:
      'Scene backgrounds (six of Onda’s, or your own pictures and videos), and for each camera: blur, remove (only you, over the scene background) or a green or blue screen keyed out, with similarity, smoothness and spill controls. Person detection runs on this computer’s GPU.',
    icon: Wallpaper,
    status: 'available',
  },
  health: {
    title: 'Stream health',
    description:
      'The status bar’s monitor opens Health: bitrate, frame rate, late frames (and how many the upload caused), delay, encoder speed and each channel’s connection, with 2 minutes of history; Onda’s and the encoder’s CPU and memory. Onda warns when the upload or the computer can’t keep up, lowers the bitrate when the upload falls behind, and offers a lighter stream (or makes it lighter by itself, if you allow it in Settings › Output).',
    icon: Gauge,
    status: 'available',
  },
  vertical: {
    title: 'Vertical output',
    description: 'A 9:16 stream for Shorts, TikTok and Reels alongside your 16:9 one.',
    icon: Smartphone,
    status: 'soon',
  },
  replay: {
    title: 'Replay buffer',
    description: 'Save the last 30 seconds with one key.',
    icon: Repeat,
    status: 'soon',
  },
  hotkeys: {
    title: 'Hotkeys and Stream Deck',
    description: 'Shortcuts for every action, plus Stream Deck and MIDI controllers.',
    icon: Keyboard,
    status: 'soon',
  },
} as const satisfies Record<string, Feature>;

export type FeatureId = keyof typeof FEATURES;

export const STATUS_LABEL: Record<FeatureStatus, string> = {
  available: 'Available',
  preview: 'Preview',
  soon: 'Soon',
};
