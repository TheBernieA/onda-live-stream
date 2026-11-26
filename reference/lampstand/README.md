# Lampstand reference code

Working code from Lampstand (`../../../projection-software`), copied as it was on 2026-11-22 for
Onda to port from. **Not compiled, linted or tested here**: its imports point at Lampstand's
packages (`@lampstand/*`). Port a piece into `src/` and adapt it; don't import from here.

| Path | What it is | Port into |
|---|---|---|
| `main/streamController.ts` | The live session: wants, ffmpeg's life, GPU/CPU pipeline, reconnects, ABR, health, status | `src/electron/session.ts` (blueprint in CLAUDE.md) |
| `main/pictureWindow.ts` (+ `pictureExtras.test.ts`) | The offscreen stream window (shared textures, frame rate) | the scene window |
| `main/ndiController.ts` | NDI feeds: offscreen windows → the NDI worker | with `src/engine/ndi/` |
| `main/security/` | Hardened webPreferences, permission handlers, CSP | the app shell |
| `preload/stream.ts`, `preload/control.ts` | The stream page's and control window's preload APIs (uses `src/electron/preload/`) | the preloads |
| `ipc/channels.ts`, `ipc/types.ts` | Every IPC channel and type (stream: `evEncode`, `streamVideo`, `streamWatch`, …) | Onda's IPC contract |
| `renderer/streamPage.ts` (+ `.html`, `wordsLayout.ts`) | The stream page: draws, mixes, taps PCM, runs `StreamEncoder` | the scene page |
| `ui/live/`, `ui/streaming.tsx`, `ui/LiveWindow.tsx`, `ui/lib/` | Live console (status, destinations, quick settings, readings), Settings › Streaming, preview hook | the creator UI |
| `sound/mixer.ts`, `sound/mixerSchema.ts` (+ test), `sound/audioPlayer.ts` | WebAudio mixer engine and its state (channels, buses, EQ, compressor, limiter) | roadmap step 4 |
| `switcher/` | Video switcher (preview/program, cut, auto, T-bar, PiP) (+ test) | scenes |
| `packaging/` | electron-builder config (ffmpeg as extra resource, fuses, koffi unpacked), Mac entitlements, packaging notes | shipping |
| `e2e/` | Stream harness, reconnect / latency / glass / perf specs, helper, test clip | Onda's e2e |
| `scripts/securityCheck.mjs` | Static hardening checklist run in `verify` | `scripts/` once the app shell exists |
| `main/streamWiring.ts` | How the controllers are built (their dependencies) and exposed: `stream.start/stop/lighter/benchmark/cover/retry/setKey`, `stream.status/keys`, recording folder, camera/mic permission | the app shell |
| `main/ipc/router.ts`, `ipc/requestSchemas.ts`, `core/result.ts`, `core/ids.ts`, `main/utils.ts` | Typed, Zod-validated IPC; the trusted-page check every stream message passes; `Result`; ids | the app shell |
| `main/security/protocols.ts`, `fileResponse.ts`, `safePath.ts`, `main/constants.ts`, `renderer/mediaUrl.ts` | The app:// and media schemes: media served with CORS and range requests, so WebAudio can hear video sources | media sources |
| `main/storage/settingsStore.ts`, `jsonFileRepository.ts` | Settings and repositories on atomic JSON writes | the app shell |
| `main/windows/windowManager.ts`, `webView.ts` | Window management (live state to the stream window); isolated web pages over the picture | the app shell; browser sources |
| `renderer-package/` | Lampstand's whole picture package: `sceneRenderer.ts` (layers, video, cameras, transitions, PiP), `inputs.ts` (camera/mic capture, `RAW_AUDIO`), `dom.ts` (output device), `mixer.ts`, `audioPlayer.ts`, masks, test pattern, tests | the scene compositor and mixer |
| `core/live.ts`, `commands.ts` (+ `core.test.ts`), `sceneSchema.ts`, `scene.ts`, `mediaPlayback.ts` | Live state (incl. mixer and switcher), the command bus with undo, camera/input layer schemas | scenes, mixer actions |
| `packaging/electron.vite.config.ts` | Builds main, preloads and each renderer page; the PCM worklet as a real file | the build |
| `e2e/streaming.spec.ts` | Lampstand's streaming, recording, inputs, mixer and NDI end-to-end tests (with the shared set-up) | Onda's e2e |
| `streaming.md` | Lampstand's streaming write-up (Onda's is `docs/engine.md`) | — |
