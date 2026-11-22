# Lampstand reference code

Working code from Lampstand (`../../../projection-software`), copied as it was on 2026-11-22 for
Beamline to port from. **Not compiled, linted or tested here**: its imports point at Lampstand's
packages (`@lampstand/*`). Port a piece into `src/` and adapt it; don't import from here.

| Path | What it is | Port into |
|---|---|---|
| `main/streamController.ts` | The live session: wants, ffmpeg's life, GPU/CPU pipeline, reconnects, ABR, health, status | `src/electron/session.ts` (blueprint in CLAUDE.md) |
| `main/pictureWindow.ts` (+ `pictureExtras.test.ts`) | The offscreen stream window (shared textures, frame rate) | the scene window |
| `main/ndiController.ts` | NDI feeds: offscreen windows → the NDI worker | with `src/engine/ndi/` |
| `main/security/` | Hardened webPreferences, permission handlers, CSP | the app shell |
| `preload/stream.ts`, `preload/control.ts` | The stream page's and control window's preload APIs (uses `src/electron/preload/`) | the preloads |
| `ipc/channels.ts`, `ipc/types.ts` | Every IPC channel and type (stream: `evEncode`, `streamVideo`, `streamWatch`, …) | Beamline's IPC contract |
| `renderer/streamPage.ts` (+ `.html`, `wordsLayout.ts`) | The stream page: draws, mixes, taps PCM, runs `StreamEncoder` | the scene page |
| `ui/live/`, `ui/streaming.tsx`, `ui/LiveWindow.tsx`, `ui/lib/` | Live console (status, destinations, quick settings, readings), Settings › Streaming, preview hook | the creator UI |
| `sound/mixer.ts`, `sound/mixerSchema.ts` (+ test), `sound/audioPlayer.ts` | WebAudio mixer engine and its state (channels, buses, EQ, compressor, limiter) | roadmap step 4 |
| `switcher/` | Video switcher (preview/program, cut, auto, T-bar, PiP) (+ test) | scenes |
| `packaging/` | electron-builder config (ffmpeg as extra resource, fuses, koffi unpacked), Mac entitlements, packaging notes | shipping |
| `e2e/` | Stream harness, reconnect / latency / glass / perf specs, helper, test clip | Beamline's e2e |
| `scripts/securityCheck.mjs` | Static hardening checklist run in `verify` | `scripts/` once the app shell exists |
| `streaming.md` | Lampstand's streaming write-up (Beamline's is `docs/engine.md`) | — |
