# Backlog: everything considered, not done yet

Every feature or improvement that has been asked for, designed or noticed and isn't finished,
in one place. Keep it current: when something lands, delete its line (and update its status in
`src/renderer/studio/features.ts`, which drives the in-app Features page); when something new
comes up, add it here.

**Status words:** *UI ready* = designed and usable in the studio, waiting on the engine
connection. *Planned* = decided, not started. *Investigate* = needs a decision or a measurement
first. *Not possible* = can't be done as asked; the alternative is noted.

Roadmap order lives in `docs/roadmap.md`; this file is the complete list.

## Going live (roadmap step 2)

| Item | Status | Notes |
|---|---|---|
| Stream settings move to main's settings store | Planned | Today they're per-computer prefs in localStorage (`state/prefs.ts`). |
| Check a stream key works before going live | Investigate | A test connection to the ingest (reachability exists; a key test means a short publish). |
| End-to-end tests | Planned | Record, stream to a local RTMP server, reconnect (port `reference/lampstand/e2e/`). |
| "Connecting" until a server answers | Planned | ffmpeg's clock runs through the output queue before the RTMP handshake, so LIVE shows for a few seconds even when nothing gets through; "on air" (reconnect vs restart) already waits 10 s (`ON_AIR_MS`). |
| GPU pipeline on Windows / Intel Mac | Untested | Built and measured on an M-series Mac only. |

## Picture

| Item | Status | Notes |
|---|---|---|
| Scene compositor | Planned | Port `reference/lampstand/renderer-package/sceneRenderer.ts`. Draws the logo at `logoBox()`. |
| Sources: capture | Cameras in studio | Cameras work in the studio (Cameras panel: pick, quality, mirror; `lib/cameraPool.ts` opens each once); they reach the stream with the compositor. Microphones and desktop audio are mixer channels (Settings › Audio; shown as available in the picker). Still planned: app audio, screen, screen region, window, game (Windows), NDI input, Spout (Windows) / Syphon (macOS). Listed in Sources › + (`sources/catalog.ts`). |
| Sources: media | Planned | Video / music, image, image slideshow, web page (OBS browser-source URLs), text, colour panel. |
| Media and text on the stream | UI ready | Media library (rail › Media) and text graphics (rail › Text) are placed per scene (`scenes/sceneItems.ts`) and play in the studio; the compositor draws them into the stream, and video and background-audio sound joins the mixer with the sound engine. |
| Text: read text from a file, import a font file (fonts must be installed for now), exit motion when an item is deleted (it cuts) | Planned | |
| Music playlist (queue, shuffle, crossfade, ducking) | Planned | Background audio plays one track with loop today. |
| Onda sources and widgets | Planned | Phone camera, guest, chat overlay, text templates, stickers and GIFs, music playlist, background templates, clock and countdown, viewers and goals. |
| Source transforms (move, resize, crop), visibility, lock, order | Planned | |
| Real scene thumbnails | Planned | Cards show a tint until the compositor renders them. |
| Studio mode pictures | UI ready | Edit / Live, cut and fade work in the studio; real pictures need the compositor. The fade is a fade-in of the new scene; a true crossfade comes with the compositor. |
| More transitions (slide, stinger, move) | Planned | OBS's Move Transition is the reference. |
| "Swap Edit and Live after a transition" option | Investigate | OBS has it; PRISM doesn't. |
| Phone as a camera: Onda phone link | Planned | QR code, phone browser page, WebRTC over the local network. Phones need a secure page to use the camera, so it needs HTTPS on the LAN or a relay; decide which. Continuity Camera and Windows connected cameras already appear in the Cameras panel. |
| Cover (hide Live) | In studio | Picture, title, countdown, music with fades, mic muting, ⌘⇧B. Next: reaches the stream with the compositor; cover presets (several saved covers); pause background music under the cover; auto-uncover when the countdown ends (option). |
| Green screen (chroma key) | In studio | `effects/renderer.ts` (WebGL2; maths in `effects/chroma.ts`): key colour, similarity, smoothness, spill. Reaches the stream with the compositor (draw the processor's canvas). Next: a colour picker that samples the screen from the picture; crop/garbage matte. |
| Background blur / removal / replacement without a green screen | In studio | MediaPipe selfie segmenter (landscape) on the GPU, loaded on first use (`effects/segmenter.ts`); scene backgrounds (presets + own media). Needs decent light: a very dark frame gives an empty mask. Next: a low-light boost for detection only; per-camera background (not just the scene's); animated preset backgrounds. |
| LUTs (.cube) | Planned | |
| Vertical output (9:16) | Planned | Second scene window and encode, or a crop. |
| Logo: show only while live, per-scene logos | Investigate | |
| NDI input | Planned | Lampstand only sends NDI. |
| NDI output UI | Planned | The engine's sender and worker are ported; no settings page yet. |

## Sound (roadmap step 4)

| Item | Status | Notes |
|---|---|---|
| Mixer: what's left | Partly built | Built: every mic and the Media channel through `audio/channelStrip.ts` on the stream (trim, delay, gate worklet, low and high cuts, 6-band EQ, compressor + make-up, fader, pan), noise suppression at capture, master + limiter; studio meters and Listen (bus A / solo on headphones, `lib/studioMix.ts`). Left (the 6-band EQ, its graph and spectrum, presets and the desk link are built): Media channel meter in the studio (its players play on the monitoring device, outside the studio mix); the stream's own levels (from the stream window) while live; bus B with guests; a better denoiser (RNNoise worklet) than the browser's; a de-esser; the desk link on a real desk (X32/X Air profiles are from Behringer's documents, tested against a pretend desk); non-OSC desks (Allen & Heath MIDI, Yamaha), Wing and Soundcraft Ui profiles, X32 .chn import; the import/export file dialogs clicked through; a spectrum for Media and guest channels (no studio strip yet); EQ band solo, a compare spectrum, multi-step EQ undo. |
| Bus B mix-minus to guests | Planned | With guest calls. |
| Desktop audio | Built (macOS 14.2+) | `getDisplayMedia` answered by main with `{ video: <the asking frame>, audio: 'loopback' }` (CoreAudio tap; no screen access). Without System Audio Recording permission the track arrives ended: the mixer row says so and opens Settings. Onda's own sound is left out (`restrictOwnAudio`, measured across windows). Next: Windows test, app audio (one app's sound). |
| App audio (one app's sound) | Investigate | |
| Mixer: from Lampstand | Partly ported | Ported: the parametric EQ, its graph and spectrum, presets, imports and the desk link (shared code in `src/engine/audio/`). Still in Lampstand only: ducking under voices, a BS.1770 loudness meter (−14 LUFS) and polarity: port them (its `stripSettings`, `loudness`, `ducking` and `mixer.worklet.js` are pure and tested). |
| De-esser | Planned | A split-band compressor on the "s" range (about 5–8 kHz) of a voice. |
| Adjustable send levels | Planned | Each channel's send to a bus at its own level, not just on or off. |
| Audio follows video | Planned | A channel comes up while its scene or camera is live and goes down otherwise. |
| Stereo-linked channels | Planned | Two channels as one stereo pair: one fader, mute and processing. |
| Mixer snapshots | Planned | Store the whole mix and recall it in one click. |
| "Add audio input" button in the mixer | Planned | Shows "soon" today. |
| Disable Windows audio ducking | Investigate | Only matters if capture uses a communications stream. |
| Low-latency audio buffering (NDI/DeckLink) | Investigate | PRISM has it. |
| Voice preset (one-click mic chain) | Planned | |

## Creators

| Item | Status | Notes |
|---|---|---|
| Platform sign-in (Twitch, Kick; Facebook extras) | YouTube in testing; Facebook built, untested on a real app | YouTube: browser + PKCE + loopback (Google app in Testing until verified). Facebook: Login for Devices (`src/electron/facebook/`), Pages per destination, live video made at go-live; needs a Meta app (App ID + client token), App Review, business verification, and a real test that device login grants `pages_*` (Meta doesn't document it; fallback: a server holding the App Secret). Next: Facebook chat/viewers, profiles and groups (pasted key today), Twitch, then Kick. |
| Stream info on other platforms | YouTube done | Title, description and thumbnail apply to YouTube (`src/electron/liveInfo/`) on go-live and with Apply now. Next: Twitch (title + category via Helix `channels`), Facebook (title + description on the live video), Kick (title) as each sign-in lands; category/game picker; tags; privacy (public/unlisted); scheduling a broadcast from Onda. Thumbnail upload needs a verified YouTube channel (the result says so). |
| Category / game, description, tags | Planned | |
| Viewers and likes per channel | YouTube done | `src/electron/youtube/liveStats.ts` (every 30 s while live). Next: Twitch, Facebook, Kick with their sign-ins. |
| Unified chat (read and reply) | YouTube done | `src/electron/chat/` (ChatHub + one provider per platform; YouTube polls at its own pace, ≥ 5 s, only while the Chat panel shows, because each poll spends the daily API quota). Next: Twitch (EventSub/IRC, no quota), Facebook, Kick; a chat overlay source; moderation (delete, time out); YouTube's streaming chat endpoint to save quota. |
| Chat overlay on the stream | Planned | |
| Guest calls by link | Planned | WebRTC; guest video as a source, sound as a mixer input with a mix-minus. |
| WhatsApp calls in Onda | Not possible | WhatsApp has no way for other apps to answer its calls. Alternative: capture the WhatsApp window and its sound as a source. |
| Alerts (follows, subs, donations) | Planned | As browser overlays. |
| Replay buffer | Planned | Tab in Output › Advanced is "soon". |
| Clip markers | Planned | |
| Drawing on the picture | Investigate | PRISM has a pen tool over Edit. |

## Recording

| Item | Status | Notes |
|---|---|---|
| MKV (and other formats) | Planned | MP4 only today. |
| Separate high-quality recording encode | Planned | Today the recording is the stream's encode. |
| Choose the recording folder | Planned | Needs a folder dialog over IPC. |

## Plugins and OBS compatibility

| Item | Status | Notes |
|---|---|---|
| Browser overlays and widgets | Planned | With web-page sources (isolated `WebContentsView`, `reference/lampstand/main/windows/webView.ts`). |
| obs-websocket compatible server | Planned | Lets Stream Deck, Touch Portal and Companion drive Onda. |
| Import OBS scene collections | Planned | |
| Onda plugins (sandboxed, web-based) and a catalogue | Planned | Design the API and permissions first. |
| Native OBS plugins | Not possible | They're compiled for libobs. Settings › Plugins maps popular ones to Onda equivalents. |

## Studio and workspace

| Item | Status | Notes |
|---|---|---|
| Pop-out (floating) docks | Planned | |
| Layout presets (e.g. "Just chatting", "Gaming") | Planned | |
| Hotkeys | Planned | Settings › Shortcuts lists the first ones as "soon". |
| Stream Deck, MIDI, OSC control | Planned | Lampstand has MIDI and OSC to port. |
| Rename audio inputs; reorder mixer strips | Planned | |
| Scene drag-to-reorder | Planned | |
| Light theme | Investigate | |
| Translations | Investigate | |

## Engine quality (measure first)

| Item | Status | Notes |
|---|---|---|
| VideoToolbox true CBR (`-constant_bit_rate 1`) | Investigate | Listed in `docs/roadmap.md` › Quality experiments. |
| NVENC spatial AQ / multipass by default | Investigate | Available as advanced settings already; default unchanged. |
| x264 strict CBR (`nal-hrd=cbr`) | Investigate | |
| Balanced at 4–4.5 Mb/s | Investigate | |
| Adaptive bitrate on the CPU pipeline | Partly | `engine/uploadGuard.ts`: restarts lower when behind (a short break each time); never climbs back in a session. The GPU pipeline (the default where the hardware allows) changes bitrate without a break (`BitrateController`). |
| One channel dropping restarts every channel | Investigate | A channel that drops (others fine) is reconnected by restarting the whole encoder, a short break for every viewer, every attempt (now with growing waits and a 10-minute give-up). Better: restart only that output (a second ffmpeg, or tee's `onfail=ignore` + a lone relaunch). Review 2026-12-05. |
| Stream sound past the stream page's main thread | Investigate | PCM batches (512 frames, ~94/s) go worklet → page → IPC, so a page stall over 150 ms is a gap. Logged streams show none (`audioPaddedMs` 0); if one appears: a MessagePort from the worklet straight to main, batches of 2048. |
| Fades and mutes on a GainNode | Investigate | Cover music fades and the background volume set `el.volume` per frame/slider step (possible zipper noise); the cover cuts Live's video sound at once (a possible click). `setTargetAtTime` on a per-element gain in the stream window. |
| A real crossfade between scenes | Investigate | A fade unmounts the old scene at once and fades the new backdrop in from black; items cut. Keep the outgoing layer for `fadeMs`. |
| Encoder resize keyframe from the old size | Investigate | Lighten/restore resize in place; the worker's last picture can be the old size for the first keyframe. If Chrome rejects it, the GPU is marked broken for the session. Drop a mismatched `latest` in `begin`. |
| CPU pipeline: a fresh 8 MB buffer per paint | Measure | `programWindow` `toBitmap()` allocates per paint at 1080p (~250 MB/s of garbage in main). A small ring of buffers; measure with `loopMaxMs` / `main stalled` first. |
| CPU pipeline judder (paint vs pump clocks) | Measure | The window paints at fps and `FramePump` samples on its own clock: a beat can drop/duplicate a frame. Paint at 2× or align phases. |
| Recording frozen by upload stalls | Investigate | Stream outputs block the whole tee when their 4 s queue fills; a recording then gets repeated frames. `drop_pkts_on_overflow` on stream outputs, or recording on its own path. |
| Stream window: smaller costs | Investigate | Skip persistence there (`lib/persisted.ts`), throttle the mixer part to ~30 Hz while a fader drags, visualizer draws only on change, `EffectCanvas` shows the processor's canvas when it's the only view, cameras at the stream's fps (asked for 30). |
| Media file streams on aborted requests | Measure | `media/fileResponse.ts` streams a file per range request; if Electron doesn't cancel the body when Chromium aborts one, a looping/seeking video holds a file descriptor per loop. Check with `lsof -p <main>` after 30 min of a looping video; destroy the stream on abort if so. |
| `ONDA_PROFILE_MAIN` over hours | Investigate | Developers only: one profile for the whole session at 1 ms sampling; a 6-hour session's `JSON.stringify` at the end would stall main. Rotate every 10–15 min. |
| A lone 374 ms main stall | Measure | Seen once in a 15-minute soak (no GC, app-metrics 20 ms before it); padded 333 ms of sound. Watch `main stalled` lines on real streams. |

## Shipping and platforms

| Item | Status | Notes |
|---|---|---|
| Packaging (electron-builder), notarisation, Windows installer | Planned | Mac Info.plist needs microphone and camera (and later screen) usage descriptions and the audio-input entitlement. |
| Auto-update | Planned | |
| Windows testing | Investigate | Nothing has been run on Windows yet: title bar buttons, NVENC/QSV/AMF/MF arguments, Phone Link camera. |
| Intel Mac testing | Investigate | No Rosetta on the dev Mac. |
