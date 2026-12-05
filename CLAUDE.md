# Onda — instructions for Claude

Onda is a desktop livestreaming app for **creators** (YouTube, Twitch, Facebook, Kick, any
RTMP(S) service, plus direct SRT/UDP links and local recording). Its engine is the one built and
proven in **Lampstand** (a church presentation app, `../projection-software`), which streams
stably on Windows and macOS: GPU-first encoding, ~0.2 s added delay, and it stays live through
weak uploads and network drops. Onda reuses that engine and builds a creator-focused app
around it.

**Status (2026-11-23):** the engine's modules are ported with their tests (`src/engine/`); the
Electron helpers and the hardware encoder are ported (`src/electron/`, `src/renderer/encoder/`);
ffmpeg build scripts and binaries are in place. The **app shell and studio UI** exist (hardened
window, dockable workspace, live title, logo overlay, mixer, settings with guide and feature list;
see "The studio" below). **Going live works** on both pipelines (GPU by default where the hardware
allows, CPU otherwise): `src/electron/session.ts` + `programWindow.ts` + the stream page
(`src/renderer/program`, drawing `studio/Picture`, mixing in `program/ProgramSound` +
`lib/streamMix.ts`, encoding with `renderer/encoder` on the GPU pipeline). Adaptive bitrate (GPU),
the upload guard (CPU), reconnects, backup ingests and the stuck-start switch are built. **Not
built yet:** preview frames for other windows, the e2e suite. Next steps are in
`docs/roadmap.md`.

Read `docs/engine.md` before touching streaming: it explains every behaviour below and why.

## Commands

```bash
export PATH="$HOME/.nvm/versions/node/v22.21.0/bin:/opt/homebrew/bin:$PATH"   # Node 22 (.nvmrc)
pnpm install
pnpm verify          # typecheck (node + web configs) + lint + unit tests — run before every commit
env -u ELECTRON_RUN_AS_NODE pnpm dev    # the app with hot reload (electron-vite)
pnpm build && env -u ELECTRON_RUN_AS_NODE npx electron .   # the built app (out/)
pnpm test            # vitest, src/**/*.test.ts
pnpm ffmpeg:prepare  # put the platform's ffmpeg in resources/ffmpeg/<platform>-<arch>/
pnpm ffmpeg:build:mac  # Onda's own Mac ffmpeg (mbedTLS); needs Xcode CLT + brew nasm pkgconf
pnpm dist:mac:local    # Mac installer for your own Macs (release/<version>/*.dmg); docs/packaging.md
pnpm dist:win          # Windows installer (Onda Setup <version>.exe); on a PC, or a Mac with Rosetta
# All three installers on GitHub: push a tag v* (.github/workflows/release.yml)
```

ffmpeg binaries for mac-arm64, mac-x64 and win-x64 were copied from Lampstand into
`resources/ffmpeg/` (gitignored). `resources/ffmpeg/README.md` explains each.

## Working rules

- Run `pnpm verify` before saying something works; say what was verified and what wasn't
  (e.g. Windows or Intel-Mac behaviour that can't be run here).
- Commit when a piece of work is done and verified. **Never push** unless asked.
- **Stream keys are secrets**: stored with Electron `safeStorage` (keychain/DPAPI), never in
  settings files, never logged (pass every ffmpeg line and URL through `redactKeys`), never sent
  back to a renderer (a UI may only set, forget, or ask "is one saved?"). Accept only `rtmp://` /
  `rtmps://` for services.
- Electron hardening on every window: `contextIsolation: true`, `sandbox: true`,
  `nodeIntegration: false`, a strict CSP, preload APIs that expose verbs (not `ipcRenderer`),
  IPC arguments validated with Zod in main, navigation and `window.open` denied except https links
  opened in the OS browser.
- Keep the engine **pure Node** (`src/engine/` never imports Electron): Electron specifics are
  injected (`configureFfmpeg`, a `Logger`, the window/texture plumbing in `src/electron/`). That is
  what keeps it unit-testable.
- Port from `reference/lampstand/` rather than reinventing: it's the working code. Adapt names
  (`LAMPSTAND_` → `ONDA_`), settings and IPC; keep the timing constants and logic unless a
  measurement says otherwise.
- Treat downloaded files and archives as untrusted (own folder; don't run scripts from them).
- Plain, direct replies: lead with the outcome.

## How complete the port is (checked 2026-11-23)

Every file a Lampstand livestream depends on was traced through all its imports (111 files) and
compared with this repo:

- **Ported and tested in `src/`:** the whole engine (every function and class the stream and NDI
  controllers call — 49 names, all present), the GPU frame hand-off, the hardware encoder worker,
  the PCM tap, the key store, atomic writes, NDI runtime and sender, ffmpeg and its scripts.
- **In `reference/lampstand/` to port** (tied to Lampstand's settings/windows/IPC): the session
  controller and its wiring, the stream window and page, preloads, IPC router and contract, media
  protocols (CORS for WebAudio), settings store, window manager, web-page layers, the picture
  compositor (`renderer-package/`), the **mixer** (engine `renderer-package/mixer.ts`, state and
  actions `sound/mixerSchema.ts` + `core/live.ts`, capture `renderer-package/inputs.ts`, output
  device `dom.ts`), the switcher, the Live console UI, packaging and build config, e2e tests.
- **Not needed** (Lampstand content): songs, Bibles, themes, slides and lyrics layout, timers,
  stage displays, screen layouts, the media library, fonts.

So nothing a livestream needs is missing; what remains is building Onda's app around it
(roadmap steps 1–2), starting from the reference code.

## Layout

```
src/engine/            the streaming engine (pure Node) — ported from Lampstand main/stream + core
src/engine/ndi/        NDI sender: runtime discovery + worker (koffi, NDI Tools' runtime)
src/electron/          main-process helpers that need Electron: textureRelay, secretStore
                       (safeStorage), atomic (crash-safe JSON writes)
src/electron/preload/  preload helpers: gpuFrames (shared texture → VideoFrame), listen
src/electron/main.ts   the app's entry: hardening, configureFfmpeg, the studio window
src/electron/ipc.ts    every IPC handler (sender must be Onda's page; arguments Zod-parsed): encoder
                       detection, stream keys (save / which are saved / forget, never read back)
src/electron/ipcContract.ts  IPC channel names and payload types (shared by main and preload)
src/electron/media/    the media library (ids → files the creator imported; media-library.json in
                       userData), the onda-media://item/<id> scheme (library files only, byte
                       ranges for seeking); src/electron/mediaTypes.ts: what Onda plays
src/electron/accounts/ platform sign-in: oauth.ts (PKCE, callback parsing), loopback.ts (one-off
                       127.0.0.1 server), google.ts (client ID, token exchange, channel, revoke),
                       accounts.ts (connect/status/disconnect; several channels per platform, one
                       sign-in each (Brand Accounts); a JSON list of refresh tokens in SecretStore as
                       account:<platform>; the page gets channel ids and names). Client secret from
                       MAIN_VITE_GOOGLE_CLIENT_SECRET in .env.local (see .env.example; never committed).
                       Facebook routes to src/electron/facebook/ (below)
src/electron/facebook/ Facebook sign-in and live videos. deviceLogin.ts (Login for Devices: a code the
                       person types at facebook.com/device; the app ID + client token only, never the
                       App Secret); FACEBOOK_SCOPES are required (pages_show_list, pages_read_engagement,
                       pages_manage_posts), FACEBOOK_OPTIONAL_SCOPES only for thumbnails, accounts.ts (FacebookAccounts: people signed in, ~60-day tokens in
                       SecretStore as account:facebook, their Pages and Page tokens from /me/accounts;
                       the page gets ids and names), liveVideos.ts (FacebookLive: at go-live, before
                       ffmpeg, POST /{page}/live_videos status=LIVE_NOW; the key in its
                       secure_stream_url is the destination's key for the session (getKey), never
                       saved; end_live_video when the stream ends; Apply before going live makes it
                       an UNPUBLISHED draft (title, description, thumbnail, read back; a permalink
                       to check it) that going live publishes, and quitting deletes if unused;
                       `liveVideos()` feeds chat and readings), liveStats.ts (FacebookStats: every
                       15 s while streaming to a Page, `live_views` + the reactions total on the
                       video behind it, summed over Pages, posted as LiveStats 'facebook'), graph.ts (Graph v27.0, token in the
                       Authorization header, GraphError, facebookFailure). A destination's `page`
                       (DestinationDialog's "Go live on") replaces its key. App ID / client token from
                       MAIN_VITE_FACEBOOK_APP_ID / MAIN_VITE_FACEBOOK_CLIENT_TOKEN
src/electron/chat/     live chat: ChatHub (follows every connected account's chat only while the
                       page watches), PollingProvider (run numbers, one timer), youtubeChat.ts
                       (find the live broadcast, poll ≥ 5 s, send; readItems maps messages),
                       facebookChat.ts (comments on the Page live videos FacebookLive streams to,
                       `liveVideos()`; Page token; newest 50 every 4 s, each passed on once; replies
                       as the Page; refused permission → status 'noPermission')
src/electron/security/ CSP (prod meta tag / dev header), hardened webPreferences, permission policy
                       (permissions.ts: Onda's own page only, microphone + output choice only), trust check
src/renderer/encoder/  the GPU pipeline's encoder (WebCodecs, in a worker) + the PCM audio tap
src/renderer/studio/   the studio UI (React 19, Zustand, Tailwind v4, lucide icons) — see "The studio"
electron.vite.config.ts  builds main, the sandboxed (CommonJS) preload and the studio page
scripts/               buildFfmpegMac.sh, prepareFfmpeg.mjs, throttle.py (slow-uplink relay for tests)
resources/ffmpeg/      platform ffmpeg binaries (gitignored) + README
docs/engine.md         how the engine works, measurements, and why
docs/roadmap.md        what to build next
docs/backlog.md        every feature considered and not done (keep current: delete what lands, add what comes up)
TODO.md                what's left, in priority order (tick what lands; keep in step with the backlog)
reference/lampstand/   Lampstand code to port from (controller, stream window/page, preloads, IPC,
                       Live console UI, mixer, switcher, NDI controller, hardening, packaging,
                       e2e harnesses) — NOT compiled/linted; see its README.md
```

## The studio (`src/renderer/studio/`)

- **Feature status lives in one place**: `features.ts` (`available` / `preview` / `soon`); the
  developer-side list of everything not done is `docs/backlog.md`. Update both together. The
  Settings › Features page, the guide's legend and every "Soon"/"Preview" badge read from it.
  When a feature lands, change its status there.
- **Pure logic in plain modules with tests**, components stay thin: `layout/dockLayout.ts` (move,
  hide, show, collapse, resize, repair a saved layout), `audio/levels.ts` (fader law, dB),
  `platforms/platforms.ts` (platforms, title limits, grapheme counting),
  `overlay/logoPlacement.ts` (anchors, snapping; positions are fractions of the picture).
- **Stores** (`state/`): one Zustand store per domain (`layout`, `studio`, `mixer`, `prefs`, `ui`).
  Always select (`useXStore((s) => s.part)`; lint enforces it). Persisted ones go through
  `lib/persisted.ts`, which Zod-checks what comes back and falls back to defaults. These are
  per-computer UI preferences in localStorage; stream settings move to main's settings store with
  the session. Stream keys never go here.
- **Output settings** (`settings/output/`): Simple (performance modes) or Advanced (tabs:
  Streaming, Audio, Recording, Replay buffer). Advanced writes `quality` and `encoding` (the
  engine's `EncodingSchema`); `videoCodecArgs` applies them per encoder (`ENCODER_CAPS`; a
  setting an encoder can't honour falls back to the default) and `resolvePerformance` uses the
  values as set. Defaults give exactly the old arguments (`encoding.test.ts` pins them). The
  encoder list comes from main (`window.onda.detectEncoders`: `probeEncoders` test-encodes each).
  They reach ffmpeg once the session passes `tuning: settings.encoding` to `buildArgs` and
  resolves `audioEncoder` 'auto' with `probeAacEncoder`.
- **Audio settings** (`settings/AudioSection.tsx`): Mic/Aux 1–4 are mixer channels
  (`setSlotDevice` in `audio/mixerModel.ts`: a slot with a device is a channel, a disabled slot
  has none), each with a live `LevelMeter` (draws to the DOM per frame, no React renders); meter
  decay and peak type (`audio/meterBallistics.ts`, IEC PPM rates, interpolated true peak) apply
  to every meter; the monitoring device has a test chime (`AudioContext.setSinkId`). Desktop
  audio waits for capture.
- **Media and text** (rail › Media, rail › Text; `drawers/`): the library comes from main (paths
  never reach the page; dropped files go through `webUtils.getPathForFile` in the preload).
  Scenes hold items (`scenes/sceneItems.ts`: media or text, each with a logo-style placement);
  `studio/StageItems.tsx` draws them on every stage, selectable, draggable, resizable, with a
  toolbar. Live (or the single picture) plays video sound; Edit is muted. Background audio is
  `shell/BackgroundAudio.tsx` on the monitoring device. Text templates: `text/templates.ts`
  and `text/TextGraphic.tsx` (sizes in container units, marquee speed from `marqueeSeconds`).
  Custom text (`template: 'custom'`) sizes its box to its words (`textAspect`); every text item has
  a font (`text/fonts.ts`: '' / a preset stack / `local:<family>`, listed with `queryLocalFonts`,
  allowed by `security/permissions.ts` as 'local-fonts'), a motion (`text/motion.ts`, keyframes
  `tx-*` in styles.css; `StageItems` plays it in on mount and keeps a hidden/removed text on screen
  while it plays out, `useLeaving`), and saved styles (`state/textStyles.ts`; delete via
  `deleteTextStyle`). Leaving the Text panel lets go of the selection (`ui.ts` `leaveText`).
  The compositor draws these into the stream later (status: preview).
- **Media bar** (`media/MediaControls`, one under the pictures in `PreviewStage`): controls the
  video last selected (`state/playback.ts` `focused`, set by `media/playbackSync.ts` from the
  selection and kept after clicking away until another video is picked or it leaves the
  pictures): thumbnail, name and a Live/Preview tag, back to start, a round play/pause, elapsed,
  a seek bar (seeks on release), time left. On Live it drives the stream; only in Preview,
  Preview's copy, heard by the creator only (`cued`: the bar controls it and Live doesn't play
  the same item; like a desk's cue, never in the stream). Audio is a scene media kind too (`kind: 'audio'`): `StageItems` gives it a
  hidden `SceneAudio` player (no box on the picture; chosen in Sources). The background music
  (Media › audio › Play as background music, one track across scenes; no sidebar player) has the
  same bar plus stop, loop and volume with mute; with a video chosen and a track playing, a switch at
  the right picks one (`barTarget`: selecting a video or starting a track turns the bar to it). Playback is `{playing, position, at}` (`media/playback.ts`, pure, tested):
  every window works out the same moment from it. Groups `out` (Live/single, sent to the stream
  window as program part 'playback') and `edit` (Preview, local); every shown video gets an entry
  (`stageVideos.groupVideos`). `useFollowPlayback` makes `MediaView` and `BackgroundAudio`
  follow it at once and re-check every second (seek past 0.5 s off, loop-aware `offBy`; resume a
  player that stopped by itself). The background player store (`state/player.ts`) is a Playback too.
- **Sources** (`sources/`): `catalog.ts` lists every kind of source (capture, media, Onda's own)
  with what each does; Sources › + (or a quick button) opens `AddSourceDialog`. All are "soon"
  until the compositor; add a source kind here and it appears in the picker. `SourcesDock` lists
  the Edit scene front first, laid out like OBS/Prism: compact one-line rows (kind icon, name =
  the item's own `label` else `itemLabel`, `itemDetail` as its tooltip, a red tally when viewers
  see it via `liveView.isOnAir`), eye (state) and lock (`locked`: no move/resize on the picture)
  always at the right, then ⋯; drag to reorder (`moveItem`), double-click to edit, ⋯ or right-click for
  rename, duplicate, Put/Update on Live (`livePut`, `putOnLive`: one item without sending the
  scene), front/back. Footer: OBS's − ⚙ ↑ ↓ on the selected source, then quick adds; adding
  everything else is the header's +.
  Lock and name changes follow Live at once (`followFact`), so they never count as unsent.
- **Audio visualizer** (`visualizer/`; Sources › Add source › Audio visualizer opens the
  `visualizer` drawer, which has no rail button: `DRAWERS[d].rail`): scene items of type
  `visualizer` (style bars / mirror / wave / circle, `source` 'master' or a channel id, colour,
  bars, sensitivity). `visualizer.ts` is the pure maths (log-spaced `bandLevels`, `smoothLevels`,
  `wavePoints`; tested); `VisualizerView` draws a canvas per frame from an AnalyserNode: in the
  stream window `streamMix().analyser` (master = after the limiter; channels register their strip
  output with `addOut` in `ProgramSound`), in the studio `studioMix().analyser` (there while the
  mixer dock makes the studio's sound). `drawers/VisualizerPanel` is its properties (new: live
  preview + Preview/Go live; selected: edits in place). Shared colour dots: `components/Swatches`.
- **Scenes and studio mode** (`scenes/sceneModel.ts`): Onda always opens in studio mode (the
  switch and the Edit scene aren't saved; Edit starts on what's live). `activeSceneId` is Live (what the stream
  shows); in studio mode selecting a scene sets `previewSceneId` (Edit) and `takeLive` sends it
  live with the store's `transition` (cut or fade). Live shows a copy of its scene
  taken at each send (`scenes/liveView.ts`, store `live`), so edits stay in Edit even when Edit
  and Live are the same scene; "Go live" from a panel adds to the copy at once; the arrow and
  the Background panel's Send live light up when `editIsAhead`.
- **Follow me** (`follow/`): a camera item's toolbar switches `follow` on (`{ on, size }`, size
  Close/Waist/Full). `follow/runner.ts` (studio window only, started by App) keeps one Follower
  per followed camera (`targets.ts` `followTargets`: shown, in Edit or on Live): the stages'
  pooled stream (`acquireCamera`), MediaPipe's pose model (`detector.ts`, lite, loaded on first
  use; `.task` is served by appProtocol), `PersonLock` + `DigitalFollow` (`framing.ts`, ported
  from Lampstand's core without PTZ: keep the two in step) about 8×/s (4×/s under relief).
  Framing goes to `state/cameraViews` (by device id), to the stream window as program part
  'views' (only on a visible change), and on every stage as a CSS transform (`view.ts`
  `viewTransform`, mirror-aware) in `StageItems` `FollowFrame`: the stream window does no work.
- **Cameras** (rail › Cameras, `drawers/CameraPanel.tsx`): pick a camera, quality (720p/1080p/4K)
  and mirror (saved in prefs), then Preview or Go live. On opening, `scenes/showCameraOnOpen.ts` puts the saved camera on Live if Live has none (prefs `camera.onOpen`; `scenes/cameraItem.ts` makes camera items). `lib/cameraPool.ts` opens each camera
  once per quality for every view and closes it 1.5 s after the last; `lib/devices.ts` lists
  microphones and cameras. Scene items of type `camera`; `scenes/itemInfo.ts` holds each item
  kind's label, icon and aspect; `scenes/usePlaceItem.ts` + `PlaceButtons` add any item to Edit
  or Live; `sceneFor(s, 'edit' | 'live')` picks the scene. Side panels: `drawers/drawers.ts`.
- **Backgrounds** (`backgrounds/`; the preview's Background button opens the `background` drawer,
  `drawers/BackgroundPanel`; also Settings › Logo & background): `BackgroundOptions` shows what's on
  now, "Behind you" (the camera effect), then the pictures by tab (`BackgroundGrid`: Rooms, Scenery,
  Graphics, Yours; the cover's picker shares it). Picking a picture while no camera has an effect
  sets Remove (`autoEffect.ts`, tested), with Undo; None turns Remove off (`useChooseBackground`,
  shared with Media, whose picture/video cards have Preview, Live and Background on hover and a
  Background tag on the one in use). Each scene
  has a background (`sceneBackground.ts`: none, a preset from `presets.ts` = SVGs in
  `assets/backgrounds/`, or a media-library picture/video), drawn by `SceneBackdrop`. Camera items
  carry an `effect` (`effects/effect.ts`: none, blur, remove, chroma). `effects/processor.ts` runs
  one `EffectProcessor` per camera item (RefPool, `useEffectProcessor`): per camera frame
  (requestVideoFrameCallback) it segments (MediaPipe, `effects/segmenter.ts`, lazy) and draws
  with `EffectRenderer` (WebGL2, premultiplied alpha) into a canvas that every `EffectCanvas`
  copies. The model is in `assets/models/` (see its README). `lib/refPool.ts` is the shared
  counted-resource pool (cameras and processors).
- **Cover** (`cover/`, top bar Cover ▾, ⌘⇧B): hides Live (not Edit, not the logo) behind a
  picture (`BackgroundView`/`BackgroundGrid`, shared with scene backgrounds) with a title, an
  optional "Back in" countdown, music that fades in/out (`CoverMusic`, monitoring device,
  `fadeLevel`) and optional mic muting that restores exactly what it muted (`state/cover.ts`).
  Settings persist; `on` doesn't. A selected stage item lets go on a click elsewhere in the
  preview (`data-preview-area`), Escape, or its toolbar's ✓.
- **The packaged page** loads from `onda://app/` (`src/electron/appProtocol.ts`), not file://, so
  fetch() works (MediaPipe fetches its wasm and model); CSP allows `'wasm-unsafe-eval'` only.
- **Chat** (`chat/`): `chatFeed.ts` applies main's ChatEvents (dedupe, time order, 400 kept,
  deletions, per-platform status); `state/chat.ts` `follow()` watches only while mounted;
  `ChatDock.tsx` (status chips, feed that sticks to the newest unless scrolled up, composer).
- **Destinations** are not a dock: the top bar's channels menu and Settings › Destinations open
  one popup (`platforms/DestinationDialog.tsx`) per platform's needs (`PLATFORMS[p].server`:
  fixed, prefilled, required, or a direct link's address), checked by `destinationForm.ts` with
  the engine's own rules (`src/engine/addresses.ts`). The key goes straight to main
  (`window.onda.streamKeys.save`); the page only ever knows whether one is saved
  (`state/streamKeys.ts`). YouTube destinations pick their key per channel (`platforms/ChannelPanels.tsx`: a tab per
  connected channel, its keys default-first then newest, its status and Disconnect). Every
  connected YouTube channel gets a destination once (`platforms/channelDestinations.ts`, off, its
  default or newest key; remembered in localStorage so a deleted one stays deleted). Live
  readings carry `byChannel` (YouTube channel id / Facebook Page id): each chip shows its own.
- **Docks** sit on the right or along the bottom, never the left (`Zone = 'right' | 'bottom'`;
  saved layouts with a left zone send those docks home). A side zone whose docks are all
  collapsed shrinks to slim tabs. **Mixer sound**: `audio/stripParams.ts` (pure, tested: a channel's settings as numbers; sections that are off are neutral, never rewired) drives `audio/channelStrip.ts` (WebAudio: trim → delay → gate (`gate.worklet.js`) → low cut → EQ → compressor → make-up → fader → pan → sends + meter tap) via `useChannelStrip`/`captureMic` (denoise = the capture's noiseSuppression). The stream window builds one per mic and for Media (`program/ProgramSound`); the studio builds its own for meters and Listen (`lib/studioMix.ts`, `mixer/StudioSound` in the mixer dock; `mixer/Meter` draws per frame). Solo and bus A affect only headphones. **Desktop audio**: `captureDesktop` calls getDisplayMedia; main (`security/hardening.ts`) answers with the asking frame as the (dropped) picture and `audio: 'loopback'`, so Onda never sees the screen; macOS 14.2+ needs System Audio Recording (in dev it belongs to the app that launched Electron); an ended track = no permission (`desktopProblem`, shown on the mixer row; retried on window focus). `restrictOwnAudio: true` keeps Onda's own sound (every window) out, so media isn't doubled. Desktop never goes to bus A (it would feed back). Docks in a zone share it by `weights` (flex grow); the divider between
  two expanded neighbours drags their shares (`splitShares`), double-click evens them. The mixer is rows (`mixer/ChannelRow.tsx`: horizontal fader
  over a stereo meter, mute, solo, buses); processing opens in the **channel window** (`mixer/channel/`, state in
  `state/channelWindow.ts`): it floats over the studio or docks as the Channel dock (hidden until
  docked; `HIDDEN_UNTIL_USED` keeps it hidden in older layouts). Tabs: EQ (`EqGraph`: the strip's
  real response from `audio/eqFilters.ts` over a live spectrum from the studio strip, nodes to
  drag; `EqBands` knobs), Dynamics, Input, Presets, Desk. The EQ is 6 bands + low/high cuts
  (`mixerModel` `EqSchema`; the old 3-band EQ converts on load). Presets, imported EQs and desks
  share Lampstand's device-neutral model and fitting (`src/engine/audio/`: `processing.ts`,
  `eqText.ts`, `desk.ts` profiles, `osc.ts`; tested); `audio/channelProcessing.ts` converts Onda
  channels. Presets and desk settings are per-computer stores (`state/presets.ts`,
  `state/desk.ts`); the desk's profile and address go with each IPC call to main's
  `electron/desk/deskLink.ts` (UDP, Zod-checked, one request at a time).
- **Docks registry**: `docks/registry.tsx` maps each `DockId` to its title, icon, body, header actions and
  feature. A new dock = an id in `DOCK_IDS` + `HOME_ZONE`, and a registry entry.
- **Look ("studio-grade")**: neutral graphite surfaces (`bg`, `panel`, `raised`, `overlay`), hairline
  borders, the faint `--edge`; colour means state, like broadcast gear: `live` red (on air, Go
  live, recording), `preview` green (Preview tally), `warn` amber (Covered), one solid `accent`
  for focus/selection (Appearance: blue, graphite, violet, amber; `--accent-ink` for text on it).
  Tally outlines on the Preview (green) and Live (red) pictures and scene cards. No gradients,
  glows, glass/blur or sparkles; primary buttons are off-white, `live` buttons flat red; corners
  are tight (theme radii 4–12 px); the system font (SF Pro / Segoe UI) with SF Mono for numbers;
  uppercase only on tallies. No continuous animations except the LIVE dot.
- **Shell**: `shell/TopBar` (brand; `ChannelsStrip` from `shell/ChannelsBar.tsx`: a summary
  button whose channels slide out to the right, each with on/off, viewers and likes, open state in
  the layout store; the stream info chip (`shell/LiveTitle.tsx`: a dialog with thumbnail, title, description and each channel's status; `state/liveInfo.ts` applies through main's `LiveInfoService`, `src/electron/liveInfo/`, to the YouTube broadcast; `shell/useApplyLiveInfo` applies once when the stream goes live); OFFLINE/LIVE
  state; Record; Go live), `shell/NavRail` (Studio, Channels; Chat and Guests show/hide; Panels,
  Guide and Settings at the bottom), `shell/StatusBar`
  (output summary from `lib/outputSummary.ts`; a monitor of the stream and Onda's real CPU and
  memory, `lib/useAppMetrics.ts`, polled every 2 s while visible, that opens the Health panel).
- **Logo and background** aren't docks: Settings › Logo & background, and the Logo / Background
  buttons in the preview header (`studio/QuickLooks.tsx`) open the same controls
  (`overlay/LogoControls.tsx` in a popover, `backgrounds/BackgroundOptions.tsx` in its side panel).
- **Where shared things live** (use these, don't redeclare): `studio/contract.ts` (every type and
  constant the page shares with main: IPC payloads, `mediaUrl`, `ACCOUNT_PLATFORMS`…; page code
  never imports src/electron directly), `lib/format.ts` (`percent`, `seconds`, `fileSize`, `streamMode`),
  `components/SectionLabel.tsx` (the small uppercase group label), `scenes/sceneItems.ts`
  (`NO_ITEMS`, `cornerPlacement`, `FULL_FRAME`, `clampAspect`), `scenes/sceneModel.ts`
  (`StageTarget`, `sceneFor`, `MAX_SCENES`), `lib/refPool.ts` (`LINGER_MS`), `lib/keys.ts`
  (`isTypingTarget`, for every shortcut), `lib/math.ts` (`clamp`), `lib/records.ts` (`withoutKey`),
  `lib/streamWindow.ts` (`inStreamWindow`), `lib/sessionTally.ts` (`sessionTally`: the on-air label
  the top bar and Health share), `audio/levels.ts` (`METER_GRADIENT`), `lib/streamHistory.ts`
  (`keep`, `STREAM_HISTORY`), `lib/useDismiss.ts` (outside click / Escape, with
  `within` and `keepWhileTyping`), `components/Divider`, `components/MediaThumb`,
  `components/Field` (`Row` for settings pages, `SwitchRow` for panels and popups),
  `IconButton` (`active`, `tone="danger"`), `state/media.useMediaItems` (loads the library),
  `state/ui.editStage`, `scenes/useSendLive`.
- **Shared studio pieces**: `studio/usePlacementDrag.tsx` (move/resize/snap for items and the
  logo, `AnchorBadge`), `lib/useMonitorSink.ts` (any player on the monitoring device),
  `components/CameraProblemView.tsx` (why a camera isn't showing + Try again; `useCamera`
  retries on devicechange), `state/selectionGuard.ts` (lets go of a selection that's no longer
  on screen), `components/ErrorBoundary.tsx` (around App). Persisted stores load through
  `lib/salvage.ts`: a bad saved value costs that value (item dropped, field defaulted), never
  the whole store. Effects: one `EffectProcessor` per stage and item, one `MaskSource` per
  camera stream (segmentation shared); no WebGL2 → the plain camera.
- **Deleting asks first**: every delete or forget goes through `state/deletions.ts`
  (removeSceneItem, deleteScene, removeMediaFile, removeDestination, forgetStreamKey,
  disconnectAccount), which asks with `askConfirm` (`state/confirm.ts`, one `ConfirmDialog` in
  App) and says what goes with it. A new delete belongs there, not inline in a button.
- **Reusable UI** in `components/` (Button, IconButton, Badge/StatusBadge/FeatureBadge, Switch,
  Slider, Segmented, Row/TextInput/TextArea/StackedField (label above a control, count or note at
  its right, hint or error below), InlineRename (names edited in place), AnchorGrid (the 3×3
  position picker), Swatches, Popover/MenuItem, EmptyState, PlatformMark,
  SoonPanel). Popovers and the stage items' toolbar open in the top layer (`lib/useTopLayer.ts`:
  `popover` attribute, placed by `lib/placePopover.ts`), so no dock or stage edge covers or clips them. Tooltips: put `data-tip` (and `data-tip-side`: top, right) on an element;
  `components/TooltipLayer.tsx` draws one tooltip in the top layer (never clipped by a panel,
  placed by `lib/placeTip.ts`). Design tokens are in `styles.css` (`@theme`); the
  accent is `data-accent` on `<html>`.
- **Seeing it**: the window throttles animations when it's behind other windows. To screenshot or
  drive it, launch with `--remote-debugging-port=<port>` and use CDP (`Page.bringToFront`,
  `Runtime.evaluate`, `Page.captureScreenshot`); this Mac gives no accessibility access for
  synthetic clicks.

## Engine modules (`src/engine/`)

| Module | What it does | Key exports |
|---|---|---|
| `types.ts` | Settings schema (Zod), destinations, encoders, advanced encoding settings and what each encoder supports, status and encoder message types | `StreamSettingsSchema`, `EncodingSchema`, `DEFAULT_ENCODING`, `ENCODER_CAPS`, `ENCODER_NAMES`, `AUDIO_KBPS`, `StreamDestination`, `STREAM_ENCODERS`, `StreamStatus`, `EncodeConfig`, `EncoderReport`, `EncoderChannel`, `recommendedKbps` |
| `ffmpegArgs.ts` | ffmpeg's whole command line; addresses, keys, progress parsing, recording names (pure) | `buildArgs`, `videoCodecArgs`, `colourFilter`, `destinationUrl`, `directUrl`, `isStreamUrl`, `isDirectUrl`, `cleanStreamKey`, `plausibleKey`, `redactKeys`, `destinationFailure`, `encoderFailed`, `parseProgress`, `pickEncoder`, `teeEscape`, `sendBufferBytes`, `STALLED_WRITE_US`, `recordingName`, `freeName` |
| `ffmpeg.ts` | Finding ffmpeg; what it can do (protocols, encoders that really work, AAC); TLS setup | `configureFfmpeg`, `findFfmpeg`, `hasGoodTls`, `tlsOptionsFor`, `probeProtocols`, `probeEncoders`, `probeAacEncoder` |
| `certificates.ts` | The Mac's trusted roots for mbedTLS; checking ffmpeg accepts the file | `usableRoots`, `caFileLoads` |
| `destinations.ts` | Each destination's address, or why it can't start (pure) | `resolveDestinations`, `DESTINATION_PROBLEMS` |
| `frameClock.ts` | Frames due on the wall clock; H.264 level for a size/rate | `framesDue`, `msToNextFrame`, `avcCodecFor` |
| `framePump.ts` | CPU pipeline: frames to ffmpeg on wall-clock time, owed frames | `FramePump` |
| `flv.ts` | GPU pipeline: FLV header, avcC sequence header, video tags with real timestamps | `FLV_HEADER`, `flvSequenceHeader`, `flvFrame` |
| `backlog.ts` | Seconds of video waiting for ffmpeg | `Backlog` |
| `bitrate.ts` | Adaptive bitrate (lower on delay, climb back, ceiling, reconnect advice; floor 12 % of each target; `reset(target, start)`) | `BitrateController` |
| `flvFeed.ts` | GPU pipeline into ffmpeg: open at a keyframe with its avcC, skip ahead past 1.2 s of backlog, resume under 0.3 s (pure) | `FlvFeed`, `MAX_BACKLOG_S`, `RESUME_BACKLOG_S` |
| `pipeline.ts` | Which pipeline (GPU possible?), "couldn't connect" lines, stuck-start / quick-exit / on-air times | `gpuPossible`, `capsKey`, `connectFailed`, `STUCK_START_MS`, `QUICK_EXIT_MS`, `ON_AIR_MS` |
| `audioClock.ts` | Sound kept to the clock (silence for gaps, late batches dropped, drift nudge) | `AudioClock`, `BYTES_PER_SECOND` |
| `soundWatch.ts` | Live but silent for 15 s | `SoundWatch`, `SILENT_MS` |
| `health.ts` | CPU/memory sampling of a process; "struggling", "keeping up again" | `sampleProcess`, `isStruggling`, `isKeepingUp`, `Ring`, `parsePs` |
| `recovery.ts` | Can't keep up: warn, ease off, lighten, and come back (no flip-flopping) | `Recovery`, `RESTORE_SAMPLES` |
| `reachability.ts` | Is a destination's server answering (TCP connect, never the key) | `endpointOf`, `anyReachable` |
| `benchmark.ts` | "Check this computer": test encodes per mode | `runBenchmark`, `benchmarkArgs`, `pickBenchmarkMode` |
| `performance.ts` | Light/Balanced/Quality/Custom profiles; Auto from the machine | `resolvePerformance`, `autoMode`, `performanceProfile`, `streamSize` |
| `logger.ts` | Logger interface + a console logger that redacts keys | `Logger`, `consoleLogger` |

NDI (`src/engine/ndi/`): `ndiRuntime.ts` (`findNdiRuntime`: `ONDA_NDI_LIB`, then NDI Tools'
install places; Onda never ships the runtime) and `ndiWorker.ts` (a worker thread that loads it
with koffi and sends BGRA video + planar float audio). The controller that feeds it is in
`reference/lampstand/main/ndiController.ts`; macOS needs `disable-library-validation` to load it.

Electron side: `src/electron/secretStore.ts` (`SecretStore`: stream keys encrypted with
`safeStorage`; `set`, `get` for main only, `has`, `delete`, `names`) on `src/electron/atomic.ts`
(`writeJsonAtomic`, `readJson`, `cleanupTempFiles`). `src/electron/preload/gpuFrames.ts`
(`receiveGpuFrames`: the page's side of the shared-texture hand-off) and `listen.ts` (subscribe
without exposing the IPC event). `src/electron/textureRelay.ts` (`TextureRelay`, `sharedTexturesAvailable`) imports
each offscreen paint's shared texture and sends it to the encoding page and preview windows
(one in flight at a time; newest wins). Renderer side: `src/renderer/encoder/encoder.ts`
(`StreamEncoder`, talks over an `EncoderChannel`), `encoder.worker.ts` (frame clock + WebCodecs
`VideoEncoder`, caps probe, stats, keyframes, on-the-fly bitrate), `pcmTap.worklet.js`.

## The session (`src/electron/session.ts`; built: CPU pipeline, restarts with backoff)

**As built:** the studio sends `ProgramPart`s (`studio/program/feed.ts`: Live's copy, logo, cover,
background track, mixer) through main (`programWindow.ts`) to a hidden offscreen window at the
stream size (`onda://app/program/`), which draws `Picture` and mixes sound (mics at their faders,
media through the Media channel, master + limiter) into the PCM tap. `Session` writes its paints
(BGRA, `FramePump`) to ffmpeg stdin and the PCM (`AudioClock`) to fd 3, `buildArgs` to every
channel (`sessionPlan.toEngineDestination`; keys from `SecretStore` in main) and the recording
(Movies/Onda). Status to the studio (`state/session.ts`). The window is audio-muted; media loads
with CORS (`onda-media` is `corsEnabled`, allowed for Onda's origins only).

**CPU pipeline upload guard**: `delayMs` = sound clock − ffmpeg's time; `engine/uploadGuard.ts`
restarts lower (×0.7, floor `floorFor`: 35 % of the target, at least 1500 kb/s at 1080p, 1000 at 720p, 600 at 540p) after 6 s behind and not draining, at most every 30 s, after
`anyReachable`; a stall (falling behind ≥ 0.85 s/s: nothing getting through) never lowers (a
fresh connection after 20 s; a dead one times out in ffmpeg after 5 s and reconnects); at the
floor it restarts only for a backlog ≥ 10 s (a break costs viewers more than a delay); late
frames while > 1 s behind or in the first 20 s don't count against the computer
(`droppedUpload`); Lighten starts the lighter mode at the bitrate the upload was carrying; a restart that drops the backlog
(catch-up, lower, mode change) with nothing recording gives ffmpeg 300 ms, not 6 s, to exit
(it spent the grace pushing the dropped backlog through the dip: a 7 s gap, now ~0.3 s);
`adaptedKbps`/`advice: 'upload'` reach the status bar and a notice. A "stream health" line every
10 s (paint cost, delay, late frames, audio, `loopMaxMs`: main-process stalls). The log is also
on disk: `logs/onda.log` in userData (`src/electron/logFile.ts`, redacted lines, 5 MB + one old
file). For tuning on real networks and machines: an `upload dip` line per dip
(`engine/dipTrace.ts`: shape once a second, peak, growth s/s, how it ended); a `main stalled`
line for each main-process block ≥ 200 ms while encoding (`src/electron/stallWatch.ts`: GC
overlap, and what main did in the 3 s before via `noteActivity`); `ONDA_PROFILE_MAIN=1` writes
a CPU profile of main per session to the same folder (`mainProfile.ts`). While a session runs, main holds
`powerSaveBlocker` 'prevent-app-suspension' (App Nap throttled main's timers when the window was
covered: 330–350 ms stalls, each a sound glitch). `AudioClock` nudges drift back to within
5 ms once it passes 40 ms (judged after each batch), instead of stopping at the edge. **Health panel** (status bar): stream tiles with 2 minutes of history
(`lib/streamHistory.ts`, sampled in `HealthMonitor` even while closed), ffmpeg's CPU/memory added
to Onda's (`appMetrics` + `session.encoderPid`); `kbps` falls back to the recording's growth, else
the target (`kbpsSource`), since ffmpeg reports N/A when tee'ing or writing MP4. `isStruggling`
(every 2 s) → `advice: 'computer'`; one burst of late frames doesn't count. **Can't keep up**: `engine/recovery.ts`
(`Recovery`, tested) decides each 2 s sample: warn and ease off the studio (status `easeOff` →
`state/relief.ts`: Edit preview paused with "Show preview", studio camera effects at every
other frame via `effects/frameStride.ts`, which only the studio sets); clear after 30 s keeping
up (`isKeepingUp`; a struggle after having come back keeps the ease-off for the session); `autoLighten` steps down 30 s after the
warning; lightened and 2 minutes steady → back up one mode (by itself with `autoLighten`, else
offered: `canRestore`, `restoreTo`); struggling within 5 minutes of going back up → stays light.
Mode changes ≥ 60 s apart; switching `autoLighten` while live applies at once (`session.setAutoLighten`). `Session.lighten` / `restore` (stack `heavier`; `lighterProfile`;
settings unchanged; each a new recording part; the stream window is resized in place, never
reloaded, so its videos, music and effects carry on). Notices: `shell/recoveryNotices.ts` (tested). A recording started with the stream
(`recordingWithStream`) ends with it. YouTube readings: `src/electron/youtube/` (shared
`findLiveBroadcast` with the "Stream now" fallback, `broadcastStats`, `channelStreams`;
`keyChannels.ts`: which connected channel a destination's key opens (each channel's own key
list, cached 10 min), a channel's keys by name and saving one for a destination (page:
`state/streamKeys` `channels`/`takeChannelKey`, `platforms/ChannelKeys.tsx`); chat, live stats
and stream info all use the key's channel, never just the first connected;
`LiveStatsService` follows the session, posts `LiveStats` to `state/liveStats.ts`; with the
key's `streamId` it also reads YouTube's own view, `ingestView` (stream active/inactive, health
good/ok/bad/noData, the bound broadcast's state, privacy, auto-start), logs `youtube sees` on
each change, and the page turns it into `youtubeProblem`: Health banner, channel chip, a notice.
Onda's "On air" only means ffmpeg is sending; this is whether viewers get it). **YouTube events**
(`youtube/autoBroadcast.ts`, `AutoBroadcast`; every YouTube call goes through `youtube/client.ts`: the API addresses, `youtubeGet`/`youtubeSend`/`youtubeUpload`, `YouTubeError`, `reasonOf`, `isQuota`, `youtubeFailure`): going live (`sessionStart` with `broadcast`: title,
description, each YouTube destination's own privacy and latency (normal / low, the default / ultraLow; set in its destination dialog), set in the stream info dialog) gives each YouTube key
an event if none is bound to it (liveBroadcasts.insert: auto-start, no monitor stream, auto-stop
off; bind; started with a transition if auto-start doesn't take); an event already on the key is
used as it is. `LiveStatsService.onUnbound` → `heal` (at most every 2 min) remakes one that went
away mid-stream; the stream ending (`streaming` → false) `finish`es (completes) only the events
Onda made. Each event's own status is read back (`whyNoNotifications`: made for kids, unlisted,
private); if subscribers won't be told it went live, the `youtubeEvent` carries `silent` and the
page says why. Results reach the page as `youtubeEvent` notices (`state/liveStats.ts`).

**Reconnecting** is ported (below): a channel that drops after being live, or ffmpeg exiting
then, goes to `reconnectLater` (status `error: 'reconnecting'`, RECONNECTING pill, notices
"Connection lost" / "Back on air", live timer kept). **Stream outputs have a ~4 s queue**
(`use_fifo`, `STREAM_QUEUE_PACKETS`): measured through a relay that stalls 400 ms every 2 s, the
ticker went from 49 frozen frames and jumps of up to 28 px in 15 s to an even 2 px a frame.

**GPU pipeline (built 2026-11-26)**: `gpuPossible` (shared textures, not broken this session,
`ONDA_STREAM_PIPELINE !== 'cpu'`, encoder setting `auto`) → `ProgramWindow.start({ gpu: true })`
(offscreen `useSharedTexture`; paints go through its `TextureRelay` to the page) → `probe` the
size (the page's `StreamEncoder` answers a `caps` report; 4 s at most, cached per `capsKey`) →
`buildArgs({ input: 'flv' })` → `program.encode(cfg)` (waits for the page's ready) → each encoded
frame (`programVideo`, checked in main) through `FlvFeed` to stdin; the audio clock starts on the
first frame and is topped up every 20 ms. IPC: `programEncode` / `programProbe` (main → page),
`programVideo` / `programEncoder` (page → main; reports Zod-checked). An `error` report marks the
GPU broken and restarts on the CPU pipeline (the window reopens for it); a crashed window
restarts the encoder (`onReopen`). Lighten/restore resize the window in place and `begin` the
encoder at the new size. **ABR** (`BitrateController`) runs only on the GPU pipeline
(`adaptBitrate`: `{bitrate}` to the page, `reconnect` → `catchUp`, `advice: 'upload'` when
starved); the upload guard only on the CPU pipeline. **Backup ingests**: `altIngest` per session;
a quick refusal of a first start tries them once (`switchToFallbackIngest`), else
`destinationFailed` with the reason; a first start not on air after `STUCK_START_MS` switches
too; an ffmpeg without good TLS uses them from the start (`hasGoodTls`). **On air** = live for
`ON_AIR_MS` (10 s): only then is a drop an outage (`reconnectLater`); before, it's a failed
start (backoff). A hardware encoder that fails at once is dropped (`brokenEncoders`). **LIVE** waits
for a stream server to answer (ffmpeg's verbose "Successfully connected", `parseConnected`; the
rest of verbose dropped by `splitLevel`); each channel turns ok when its own server answers.

**Still to port from the blueprint below:** preview frames for other windows.

Lampstand's `StreamController` (`reference/lampstand/main/streamController.ts`, 1,678 lines) is
the blueprint. It's coupled to Lampstand's settings, windows and IPC, so it wasn't copied into
`src/`; rebuild it on the ported modules, keeping this logic:

**Wants and states.** `want = { stream, record }`; status `idle → starting → live → stopping`.
`start({stream?, record?})` / `stop(...)` change wants; a change of wants while encoding restarts
the encoder (a recording that continues keeps going, as a new part). Starting a session resets:
part 1, health history, ABR (`abr.reset(profile.videoKbps)`), reconnect state, fallback-ingest
memory. Stopping with nothing left closes the encoder and the scene window. Status goes out at most
every 500 ms (state changes at once).

**Spawning ffmpeg** (`spawnEncoder`): `findFfmpeg` (none → error `noFfmpeg`) → usable encoder
(`probeEncoders` minus ones that failed this session) → `resolveDestinations` (stream wanted but
no usable destination → error `noDestinations`; carry on if recording) → recording path (folder
fails → notice, keep streaming) → choose the pipeline (below) → `tlsOptionsFor` → `buildArgs({
input: gpu ? 'flv' : 'raw', width, height, fps, videoKbps, audioKbps, audioEncoder:
probeAacEncoder, x264Preset, encoder, streams, record, tls })` → `spawn(ffmpeg, args, { stdio:
['pipe','ignore','pipe','pipe'], windowsHide: true })` → `setPriority(PRIORITY_ABOVE_NORMAL)` →
stdin = video, fd 3 = sound (ignore EPIPE on both), stderr lines → `onLog`. A sequence number
guards every await: a newer start overtakes an older one.

**Choosing the pipeline.** GPU when: `sharedTexturesAvailable()`, not marked broken this session,
`ONDA_STREAM_PIPELINE !== 'cpu'`, encoder setting `auto`, and the page's caps report says the
hardware can do this width/height/fps (wait up to 4 s for it; cache per size). Otherwise reopen the
scene window without shared textures and use the CPU pipeline. A runtime `EncoderReport` error →
mark GPU broken, notice, restart in a fresh window on the CPU pipeline.

**GPU frames into ffmpeg** (`writeVideo(data, key, ms, config)`): every (re)start waits for a
keyframe with its avcC config (ask the page for one, and repaint); write `FLV_HEADER +
flvSequenceHeader(config)` once, take that frame's time as zero, then `flvFrame(data, key, ms -
base)`. Start the audio clock and sound watch on the first written frame. If
`backlog.seconds(stdin.writableLength) > 1.2` → stop writing, wait for a keyframe again; resume only
when under 0.3 s is waiting. Count video bytes for the bitrate reading (ffmpeg gives none when
tee'ing).

**CPU frames**: `FramePump(fps, { write: () => stdin has < 3 frames queued ? write(latest ??
black) : false, afterTick: () => audio.topUp() })`.

**Progress** (`onLog` → `parseProgress`, every second): `time > 1` → live, connecting destinations
→ ok. Delay = (sound clock elapsed − ffmpeg's stream time) + (GPU: one frame + encode ms). Feed
`BitrateController.next({ delayMs, sentKbps, at })`: `{kind:'set', kbps}` → send `{ bitrate: kbps }` to the
page and show `adaptedKbps`; `{kind:'reconnect'}` → `catchUp()` (reconnect only if
`anyReachable(endpoints)`; if the servers don't answer, let the stalled output fail by itself).
`Slave muxer #N failed` lines → that destination failed (reason from `destinationFailure`), the
rest carry on; if it had been live, it reconnects.

**ffmpeg exits on its own** (`onExit`): stopped by us → nothing. Exited within 5 s with a hardware
encoder and `encoderFailed(stderr, encoder)` → drop that encoder, respawn (libx264). Had been live
and still streaming → `reconnectLater()`. Exited within 5 s, streaming only, and stderr matches a
connection failure → try the service's fallback ingest once, else mark failed with the reason and
stop (`destinationFailed`). Otherwise restart after `BACKOFF_MS[restarts]` = 2, 5, 10, 20 s… (10
tries; reset after 60 s steady live), recording as a new part; out of tries → `encoderStopped`.

**Reconnecting** (`reconnectLater` / `tryReconnect`): one attempt at a time; outage clock starts at
the first drop. Wait `RECONNECT_CHECK_MS` = 1, 2, 3, 5 s while the network is down, or
`RECONNECT_TRY_MS` = 5, 10, 20, 30 s after a restart that reached the server but didn't get
through. Check `anyReachable` for only the destinations that are down (all, if ffmpeg is gone);
not back → wait again (no restart, no new recording part); back → restart the encoder. After 10
minutes (`RECONNECT_WINDOW_MS`, env-overridable for tests) → mark the down ones failed; keep going
if a recording or another destination is still live, else end with `reconnectFailed`.

**Stuck first start**: a first start that isn't live after 15 s → switch destinations with a
fallback ingest to it and restart once.

**Health**: every 2 s sample ffmpeg + app CPU/memory (`sampleProcess`) into rings; `isStruggling`
for 15 s → advise Light (not while the bitrate is lowered: then the upload is the cause). Log one
"stream health" line every 10 s. **Stopping**: close stdin/fd 3 so ffmpeg finishes the files; kill
after 6 s. **Quitting**: finish the recording first.

**Preview**: send frames to a preview only while a window says it's watching (renewed every 4 s,
expires after 8 s): GPU → shared textures to the preview's frame (≤30 fps); CPU → small JPEGs.

**Scene window** (`reference/lampstand/main/pictureWindow.ts`): hidden offscreen `BrowserWindow`
at the stream size, `offscreen: { useSharedTexture: true }` for GPU (plain offscreen for CPU),
`setFrameRate(fps)`, `backgroundThrottling: false`, paints only on change (call
`webContents.invalidate()` to get a fresh frame). A crashed page is reopened and the encoder
restarted.

## Platform notes

- **Mac**: ship Onda's own ffmpeg (mbedTLS) or RTMPS stalls. This dev Mac has **no Rosetta**:
  the mac-x64 binary can only be checked statically (`file`, `otool`), never run.
- **Windows**: ffmpeg 9.0.2 (Gyan's build) pinned in `prepareFfmpeg.mjs`; every hardware encoder
  is listed whatever the GPU, hence `probeEncoders`. ffmpeg runs above normal priority (Windows
  allows it; macOS needs root, so there it stays normal); `disable-renderer-backgrounding` keeps
  the hidden stream window's priority; `powerSaveBlocker` keeps the PC awake while live. The
  Health panel's encoder CPU/memory is Mac-only (`sampleProcess` uses `ps`). Never run on
  Windows yet: see TODO.md › Windows. WebCodecs hardware H.264 goes through Media
  Foundation; `isConfigSupported` decides GPU vs CPU.
- **`ELECTRON_RUN_AS_NODE`** is set in this machine's shell (from the editor): Electron then runs
  as plain Node. Launch the app and Playwright with `env -u ELECTRON_RUN_AS_NODE …`.
- **pnpm build scripts** are allow-listed in `pnpm-workspace.yaml` (Electron's download yes;
  koffi no — it ships prebuilt binaries). A new native dependency needs an entry there.
- **Tests that open listeners** (local RTMP server, proxies) are blocked by Claude Code's Bash
  sandbox: run those suites with the sandbox disabled.
- **Licensing**: ffmpeg is a separate program. Builds with x264 are GPL (v3 for the Mac build,
  because of mbedTLS): ship the licence and source pointers (`LICENSE.txt`, `SOURCES.txt` beside
  each binary). An LGPL build with only hardware encoders avoids the GPL if needed.

## Testing approach

- Unit tests next to each module (`*.test.ts`), pure logic, no network except local loopback.
- End-to-end (to add with the app): Playwright + Electron, a local RTMP server via `ffmpeg -listen
  1`, checks of the recording (h264 + aac, duration, non-black frame), reconnect through a proxy
  that freezes, latency and glass-to-glass harnesses — all in `reference/lampstand/e2e/`.
