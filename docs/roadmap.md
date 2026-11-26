# Roadmap

Onda = Lampstand's streaming engine + a studio built for creators. Order is a suggestion;
each step should end with `pnpm verify` green and, from step 2, an end-to-end test.

## 1. The app shell
- ✅ Electron 45 + electron-vite + React 19 + Zustand + Tailwind v4. Hardened window, strict CSP,
  sandboxed preload (verbs only).
- ✅ Studio UI: dockable workspace (drag, reorder, collapse, hide, resize, persisted), top bar
  with the live title (per-platform limits), Go live pre-flight, preview with a draggable logo
  overlay (9 anchors + free placement), vMix-style mixer (faders, mute/solo, M/A/B buses, trim,
  pan, sync delay, gate, noise suppression, EQ, compressor, master limiter), Settings with a
  guide and a feature list driven by `features.ts`.
- ✅ Output settings, Simple or Advanced (encoder detected on this computer, resolution, fps,
  bitrate, rate control, keyframes, preset, profile, B-frames, look-ahead, psycho-visual, AAC
  encoder and bitrate), applied by `videoCodecArgs`.
- ✅ Audio settings: Mic/Aux 1–4 devices (each a mixer input) with live meters, meter decay and
  sample/true peak, monitoring device with a test sound. Microphone access is granted to Onda's
  own page only.
- ✅ Studio mode (Edit / Live with cut or fade), Cameras page (phone as a camera), Plugins page
  (what's compatible; why native OBS plugins can't load). Everything not done: `docs/backlog.md`.
- Zod-validated IPC router (port `reference/lampstand/main/ipc/router.ts`) once there is
  something to call.
- Settings store (Zod schema, atomic writes), secret store for keys (`safeStorage`).
- `configureFfmpeg({ dataDir: app.getPath('userData'), shippedDir })` at start-up.

## 2. The session
_Built: the session on both pipelines (GPU by default, CPU fallback), adaptive bitrate on the
GPU, the upload guard on the CPU, reconnects, backup ingests and the stuck-start switch. Left:
the e2e suite below, preview frames for other windows._
- `src/electron/session.ts` from the blueprint in CLAUDE.md › "The session" (port from
  `reference/lampstand/main/streamController.ts`). Pass `tuning: settings.encoding` to
  `buildArgs`, honour `quality.encoder` (a chosen encoder means the ffmpeg pipeline), and resolve
  the AAC encoder from `encoding.audioEncoder`.
- Scene window + encoding page (`reference/lampstand/main/pictureWindow.ts`,
  `renderer/streamPage.ts`), the texture relay and encoder already ported.
- Go live / stop / record; status bar (live timer, fps, bitrate, delay, dropped, health).
- e2e: record a scene (h264 + aac, duration, non-black), stream to a local RTMP server, reconnect
  after a drop (port `reference/lampstand/e2e/`).

## 3. Scenes and sources (what creators need first)
- Scenes with layered sources: camera (getUserMedia), screen/window capture
  (`desktopCapturer`), image, video file, browser source (isolated `WebContentsView`), text.
- Transform (move, resize, crop), per-source visibility, scene switching with transitions.
- Preview / Program (studio mode).

## 4. Sound
- Feed the mixer's meters (`Meter`) from the sound engine with `meterBallistics` like
  `LevelMeter`; open each mic channel's `deviceId`; route bus A to `monitorDeviceId`.
- Desktop audio: ScreenCaptureKit loopback on macOS 13+ (`desktopCapturer` with audio),
  WASAPI loopback on Windows. "Disable audio ducking" on Windows if Chromium's capture ducks.
- A mixer (Lampstand's `packages/renderer/src/mixer.ts` engine: faders in dB, mute, solo, gain,
  high-pass, EQ, compressor, limiter on the stream bus), meters, mic + desktop/app audio.
- Noise suppression and a simple "voice" preset.

## 5. Creator features
- Multistream to several platforms at once (the tee already does it), per-destination status.
- Platform sign-in (YouTube, Twitch, Facebook, Kick) to set the studio's live title on each
  (the UI and limits exist: `platforms/platforms.ts`) and read chat into the Chat dock; chat
  overlay. OAuth in the system browser; tokens in `SecretStore`.
- Guests ("calls"): a link the guest opens in a browser (WebRTC), their video as a source and
  their sound as a mixer input, with bus B as their mix-minus return. WhatsApp has no API for
  other apps to answer its calls; the fallback is capturing the WhatsApp window and its sound.
- Backgrounds: chroma key (a shader in the compositor) and background removal without a green
  screen (a segmentation model on the GPU, e.g. MediaPipe selfie segmentation in the scene page).
- Logo: draw `studio.logo` in the compositor at `logoBox()` (already in picture fractions).
- Alerts/overlays (follows, subs, donations) as browser sources.
- Vertical output (9:16) for Shorts/TikTok/Reels alongside 16:9 — a second scene window and
  encode, or a crop of the main scene.
- Replay buffer ("save the last 30 s"), clip markers, local high-quality recording separate from
  the stream encode.
- Hotkeys and Stream Deck / MIDI control (Lampstand has MIDI and OSC to port).

## 6. Shipping
- electron-builder (mac dmg/zip with hardened runtime and notarisation; Windows nsis),
  `NSMicrophoneUsageDescription` (and camera/screen ones with sources) in the Mac Info.plist plus
  the `com.apple.security.device.audio-input` entitlement, or macOS refuses the microphone,
  `prepareFfmpeg.mjs` before packaging, licence files beside ffmpeg.
- Auto-update.

## Quality experiments (measure before changing)

The encode settings are sound (CBR, 1 s buffer, 2 s GOP, low-latency presets). These may improve
picture or sound but change timing or load, so each needs a measurement (`e2e/perf`, glass, a
slow-uplink run through `scripts/throttle.py`) before it goes in:

- VideoToolbox: `-constant_bit_rate 1` (true CBR on Apple Silicon, macOS 13+) for a steadier
  upload than the average-bitrate mode.
- NVENC: `-spatial-aq 1` (detail where the eye looks, same bitrate); `-multipass qres` for better
  CBR at a small latency cost.
- x264: `-x264-params nal-hrd=cbr` (strict CBR, what Twitch asks for).
- Balanced at 720p30 uses 3.5 Mb/s; 4–4.5 Mb/s may look clearly better where uploads allow.
  Adaptive bitrate already protects weak uploads.
- Sound: a voice chain on the mic by default (high-pass, gentle compressor, limiter on the stream
  bus) once the mixer engine is in; the mixer's defaults already describe it.

## Known gaps carried over from Lampstand
- NDI input (Lampstand sends NDI; receiving was never built).
- Adaptive bitrate is GPU-pipeline only (the CPU pipeline's ffmpeg keeps its bitrate).
- API.Bible-style usage reporting is irrelevant here; YouTube/Twitch APIs need their own keys
  and review.
