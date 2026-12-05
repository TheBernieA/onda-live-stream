# Onda — to do

What's left, in order of what matters most. Each item says why it's open. The full list of
ideas (with notes) is `docs/backlog.md`; the plan is `docs/roadmap.md`. When something lands, tick
it here, delete it from the backlog, and set its status in `src/renderer/studio/features.ts`.

_Updated 2026-11-24._

## 1. Make the stream match the studio
- [ ] **Scene compositor in the stream.** Today the stream window draws `studio/Picture` with
  the DOM. Cameras, effects (blur, remove, green screen), media and text show in the studio,
  but the stream needs the compositor to draw cameras and effect canvases reliably. Port
  `reference/lampstand/renderer-package/sceneRenderer.ts`.
- [ ] **Real scene thumbnails.** Scene cards show a tint until the compositor renders them.
- [ ] **True crossfade.** The fade is a fade-in of the new scene; a crossfade needs the compositor.
- [x] **GPU pipeline** (shared textures + WebCodecs hardware encoder; 2026-11-26) with the CPU
  pipeline as the fallback (encoder chosen by hand, `ONDA_STREAM_PIPELINE=cpu`, a size the
  hardware can't do, or a hardware failure mid-stream). Measured locally: 1080p30, 42–60 ms
  delay, 11 ms encode, no late frames, 892/892 frames in stream and recording.
- [ ] GPU pipeline on Windows (Media Foundation through WebCodecs; shared textures there) and on
  an Intel Mac: never run.

## 2. Stay live through bad networks (from Lampstand's controller)
- [x] CPU pipeline: delay measured and shown; `engine/uploadGuard.ts` restarts lower when the
  upload can't keep up (no climb back within a session); "stream health" log line every 10 s.
- [x] Reconnect after a drop (Lampstand's logic: reachability checks, 10-minute window, the
  recording carries on); tested with a relay killed for 25 s.
- [x] Stream outputs queued (`use_fifo`): network stalls no longer stutter the picture (measured).
- [x] Fallback ingest (YouTube/Facebook's other address, once, when the first start is refused)
  and the stuck-first-start switch (not on air 15 s after a first start). Checked against a local
  server that never answers; the YouTube/Facebook switch itself not tried on the real services.
- [x] "On air" needs 10 s live (`ON_AIR_MS`): through the output queue ffmpeg's clock ran even
  when a server never answered, so it looked live and reconnected forever.
- [x] LIVE waits for a stream server to answer (ffmpeg's "Successfully connected", read at
  verbose and the rest of verbose dropped); a channel shows ok once its own server answers. Checked
  against a local server (LIVE at 1.3 s) and one that never answers (stays Connecting).
- [x] Health panel live (stream tiles + history, encoder CPU/memory, "computer struggling"
  advice); log file in userData/logs.
- [ ] Late frames come in bursts (ffmpeg briefly not taking input; 7–29 in 3 min recording on
  this Mac). A 6-frame input allowance halved them in one run; not conclusive, kept at 3.
- [x] CPU pipeline copies every 1080p paint (~250 MB/s of short-lived buffers; main swings
  200–390 MB, no growth). The GPU pipeline removes it (0.2 ms of main per paint).
- [ ] Find what made a real YouTube stream run 13 late frames/s (2026-11-24, Wi-Fi, 223 ms RTT):
  ask for the "stream health" lines from a real stream; not reproduced locally.
- [x] Adaptive bitrate on the GPU pipeline (`BitrateController`): lowered 6000 → 720 kb/s on the
  fly through a 250 kb/s relay, catch-up restart only when the server answers. The upload guard
  stays for the CPU pipeline; never both.
- [ ] ABR on a real slow uplink (Wi-Fi, mobile): tuned on Lampstand's measurements only.
- [x] Reconnects checked with `anyReachable`, a 10-minute outage window, fallback ingests.
- [x] Switch to a fallback ingest when the first start is stuck.
- [x] Health sampling (CPU and memory of ffmpeg + app); advise Light when struggling.
- [x] Can't keep up: the studio eases off (Edit paused, studio effects at half rate), "Lighten
  stream" (one mode lighter), optional auto-lighten (Settings › Output, off); all of it comes
  back once the computer keeps up (preview after 30 s, mode after 2 min; latched if it fails).
- [ ] Check the relief path on a computer that really struggles (not reproducible on this Mac).
- [ ] Main-process stalls of 550–620 ms seen live on an M3 (2026-11-24, loopMaxMs; late-frame
  bursts between upload stalls). Cause unknown: read the `main stalled` lines (GC? what came
  before?) and a profile from `ONDA_PROFILE_MAIN=1 pnpm dev` of a long stream.
- [ ] Upload that dips to part of the bitrate for 10–30 s (Wi-Fi): the guard still lowers for
  good if it isn't draining after 6 s. Consider waiting longer for the first step, or climbing
  back once after a long steady spell (each climb is a break). Tune from `upload dip` lines of
  real streams (how long dips last, their growth, how many drain by themselves).
- [ ] Stream preview frames for a preview window.
- [ ] End-to-end tests: record, stream to a local RTMP server, reconnect through a freezing proxy
  (port `reference/lampstand/e2e/`).

## 3. Sound
- [x] Desktop audio (system loopback through `getDisplayMedia`; main grants sound only;
  `restrictOwnAudio` leaves out every Onda window's own sound, measured).
- [ ] Desktop audio: a permission given while Onda is open may need Onda reopened (macOS);
  the mixer retries when the window regains focus. Check on a packaged build.
- [ ] Desktop audio on Windows (WASAPI loopback; untested) and on macOS before 14.2 (unsupported).
- [ ] Packaged Mac app: `NSAudioCaptureUsageDescription` in Info.plist (System Audio Recording).
- [ ] The Media channel's meter in the studio. Media plays straight to the monitoring device,
  outside the studio's mix, so its meter stays empty.
- [x] Advanced EQ (from Lampstand): 6 bands + low/high cuts, a channel window (floating or the
  Channel dock) with a draggable graph over a live spectrum, dynamics, presets with import and
  export (also APO/REW text EQs), and a sound desk link for OSC desks.
- [ ] Desk link on a real desk (X32/M32, X Air): checked only against a pretend desk. Check
  every address and value scale; add the X32's low-cut slope and high cut if its firmware has them.
- [ ] Desks that aren't OSC (Allen & Heath MIDI over TCP, Yamaha); Behringer Wing and Soundcraft
  Ui profiles once their OSC is confirmed; import X32 .chn / scene files.
- [ ] Click through the file dialogs: presets Import… / Export, Import a desk profile (tested
  through their IPC handlers only). Desk link on Windows (a UDP firewall prompt?).
- [ ] Spectrum for Media and guest channels: the studio builds strips only for mics and desktop
  audio, so their EQ graph has no live sound behind it.
- [ ] EQ extras: solo a band (hear its range in headphones), a second channel's spectrum to compare,
  more than one EQ undo step.
- [ ] The stream's own levels while live, sent from the stream window to the mixer.
- [ ] Meters and Listen only run while the mixer panel is open; decide whether Listen should
  carry on when the panel is hidden.
- [ ] Better noise suppression (an RNNoise worklet) than the browser's own.
- [ ] A one-click voice preset (built-in presets in the Presets tab are a start).
- [ ] "Add audio input" in the mixer (shows "soon"); rename and reorder strips.
- [ ] Music playlist (queue, shuffle, crossfade, ducking under the mic).
- [ ] Still in Lampstand's mixer only (`feature/pro-mixer`): ducking under voices, a LUFS loudness
  meter on the stream (−14 target), polarity flip. (The EQ, presets, desk link and gain-reduction
  readout are ported.)
- [ ] A de-esser (tames harsh "s" sounds on a voice).
- [ ] Adjustable send levels: each channel's send to a bus has its own level (on/off today).
- [ ] Audio follows the active scene or camera: a channel comes up when its scene or camera is
  live and goes down when it isn't (vMix's "audio follow video").
- [ ] Link two channels as a stereo pair (one fader, mute and processing for both).
- [ ] Saved mixer snapshots: store the whole mix and recall it in one click.

## 4. Platforms
- [x] YouTube viewers and likes while live (`src/electron/youtube/liveStats.ts`, every 30 s);
  "stream key from another channel" detected and explained (chat + channel chip).
- [x] Several YouTube channels (Brand Accounts) connected at once; a pasted key names its
  channel (and the destination takes that name); keys picked from a connected channel, no
  copying from YouTube Studio. Chat, viewers and stream info follow the key's channel.
- [ ] Try channel keys and several channels against a real Google account (only tested against
  a fake YouTube so far). Chat follows one YouTube channel at a time (the first turned-on
  destination's); several at once needs per-channel chat status.
- [ ] Twitch, Facebook, Kick viewers and likes (with their sign-ins).
- [ ] **YouTube in production.** The Google app is in Testing (100 test users). Verification
  needs a domain, a privacy policy and a demo video.
- [ ] **Test stream info on a real YouTube account.** It's covered by tests against a fake
  YouTube, and the dialog was checked in the app, but it has never been run against YouTube.
  Thumbnails need a verified channel.
- [ ] Twitch sign-in: title + category (Helix), chat.
- [x] Facebook sign-in (Login for Devices, no App Secret) and going live on a Page: the Page per
  destination, the live video made at go-live with the title and description, ended at the end.
- [ ] Facebook with a real Meta app: device login granting the Page permissions isn't
  documented by Meta (only tested against a fake Graph API). If Meta refuses them, the fallback
  is a small server of ours that holds the App Secret and exchanges the code.
- [ ] Facebook chat, viewers and likes; the title changed while live; profiles and groups
  (today: a pasted key).
- [ ] Kick sign-in: title, chat.
- [ ] Category/game picker, tags, privacy (public/unlisted), scheduling a broadcast from Onda.
- [ ] Viewers and likes per channel (slots exist in the channels bar).
- [ ] Fetch the stream key through the account instead of pasting it.
- [ ] Chat overlay on the stream.

## 5. Sources and scenes
- [ ] Screen, window and region capture; game capture (Windows).
- [ ] Web page sources (isolated `WebContentsView`), alerts and widgets.
- [ ] Phone as a camera through an Onda link (QR code, WebRTC; needs HTTPS on the LAN or a relay).
- [ ] Crop; lock; drag to reorder scenes.
- [ ] More transitions (slide, stinger, move).
- [ ] Cover presets; pause background music under the cover; uncover when the countdown ends.
- [ ] Green screen: pick the key colour from the picture.
- [ ] Vertical output (9:16) for Shorts/TikTok/Reels.
- [ ] NDI input; an NDI output settings page (the sender is ported).

## 6. Recording and output
- [ ] Choose the recording folder (needs a folder dialog over IPC).
- [ ] MKV and other formats; a separate high-quality recording encode.
- [ ] Replay buffer ("save the last 30 s"), clip markers.
- [ ] Stream and output settings move from localStorage to main's settings store.
- [ ] Check a stream key works before going live.

## 7. Guests and control
- [ ] Guest calls by link (WebRTC): video as a source, sound as a mixer input, bus B as their
  mix-minus.
- [ ] Hotkeys (Settings › Shortcuts lists them as "soon"); Stream Deck, MIDI, OSC; an
  obs-websocket-compatible server.
- [ ] Pop-out docks; layout presets.

## 8. Shipping
- [ ] Packaging (electron-builder), notarisation, Windows installer. The Mac Info.plist needs
  microphone and camera usage descriptions and the audio-input entitlement.
- [ ] Auto-update.
- [ ] **Windows testing.** Nothing has run on Windows yet: title bar, NVENC/QSV/AMF/MF arguments,
  WebCodecs via Media Foundation.
- [ ] Intel Mac testing (this Mac has no Rosetta).
- [ ] Ship the ffmpeg licence files (`LICENSE.txt`, `SOURCES.txt`) with each binary.

## Housekeeping
- [ ] About 10 test recordings in ~/Movies/Onda from development: keep or delete.

## Windows (never run yet: needs a Windows PC)
- [ ] Go live for 20+ min with the log: encoder chosen (NVENC/QSV/AMF/MF or x264), `stream
  health` lines (late frames, paint size = stream size), `main stalled` lines.
- [ ] Lighten / Back to …: the stream window resizes in place (no `kept another size;
  reopening` line), recording parts at each size.
- [ ] A 1080p stream on a screen smaller than 1080p: paint size in the health line.
- [ ] Desktop audio (loopback), cameras, Media sound, Movies → Videos folder.
- [ ] Health panel encoder CPU/memory: `sampleProcess` has no Windows path (`ps`); add one that's
  cheap (PowerShell every 2 s is too heavy).
