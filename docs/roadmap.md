# Roadmap

Beamline = Lampstand's streaming engine + a studio built for creators. Order is a suggestion;
each step should end with `pnpm verify` green and, from step 2, an end-to-end test.

## 1. The app shell
- Electron 45 + electron-vite + React 19 + Zustand + Tailwind v4 (Lampstand's stack, so its
  patterns port directly). Hardened windows, preload API, Zod-validated IPC.
- Settings store (Zod schema, atomic writes), secret store for keys (`safeStorage`).
- `configureFfmpeg({ dataDir: app.getPath('userData'), shippedDir })` at start-up.

## 2. The session
- `src/electron/session.ts` from the blueprint in CLAUDE.md › "The session" (port from
  `reference/lampstand/main/streamController.ts`).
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
- A mixer (Lampstand's `packages/renderer/src/mixer.ts` engine: faders in dB, mute, solo, gain,
  high-pass, EQ, compressor, limiter on the stream bus), meters, mic + desktop/app audio.
- Noise suppression and a simple "voice" preset.

## 5. Creator features
- Multistream to several platforms at once (the tee already does it), per-destination status.
- Platform sign-in (YouTube, Twitch) to set title/category and read chat; chat overlay.
- Alerts/overlays (follows, subs, donations) as browser sources.
- Vertical output (9:16) for Shorts/TikTok/Reels alongside 16:9 — a second scene window and
  encode, or a crop of the main scene.
- Replay buffer ("save the last 30 s"), clip markers, local high-quality recording separate from
  the stream encode.
- Hotkeys and Stream Deck / MIDI control (Lampstand has MIDI and OSC to port).

## 6. Shipping
- electron-builder (mac dmg/zip with hardened runtime and notarisation; Windows nsis),
  `prepareFfmpeg.mjs` before packaging, licence files beside ffmpeg.
- Auto-update.

## Known gaps carried over from Lampstand
- NDI input (Lampstand sends NDI; receiving was never built).
- Adaptive bitrate is GPU-pipeline only (the CPU pipeline's ffmpeg keeps its bitrate).
- API.Bible-style usage reporting is irrelevant here; YouTube/Twitch APIs need their own keys
  and review.
