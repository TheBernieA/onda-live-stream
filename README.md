# Beamline

Livestreaming for creators, built on a streaming engine that stays live: GPU-first hardware
encoding (about 0.2 s added delay, near-zero CPU), adaptive bitrate on weak uploads, quiet
reconnects after network drops, multistreaming and a crash-safe recording at the same time.

The engine comes from [Lampstand](../projection-software), where it streams reliably on Windows
and macOS. This repository is at its start: the engine is ported and tested; the app is next.

- `CLAUDE.md` — how the project is organised and how to work on it
- `docs/engine.md` — how the engine works, with measurements
- `docs/roadmap.md` — what comes next

```bash
pnpm install
pnpm verify
```
