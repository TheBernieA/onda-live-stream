# Onda

Livestreaming for creators, built on a streaming engine that stays live: GPU-first hardware
encoding (about 0.2 s added delay, near-zero CPU), adaptive bitrate on weak uploads, quiet
reconnects after network drops, multistreaming and a crash-safe recording at the same time.

The engine comes from [Lampstand](../projection-software), where it streams reliably on Windows
and macOS. This repository is at its start: the engine is ported and tested; the app is next.

- `CLAUDE.md` — how the project is organised and how to work on it
- `docs/engine.md` — how the engine works, with measurements
- `docs/roadmap.md` — what comes next
- `docs/packaging.md` — making installers, in detail

```bash
pnpm install
pnpm verify
```

## Making installers (Mac and Windows)

A Mac gets `Onda-<version>-arm64.dmg` (and a `.zip`); Windows gets `Onda Setup <version>.exe`.
Both land in `release/<version>/`, with Onda's ffmpeg inside. Full details, including signing,
are in `docs/packaging.md`.

### Before the first build

1. **Google sign-in:** copy `.env.example` to `.env.local` and fill in
   `MAIN_VITE_GOOGLE_CLIENT_SECRET` (never committed). Without it, YouTube sign-in won't work in
   the installed app.
2. **Mac ffmpeg tools** (builds Onda's own ffmpeg the first time, for secure streaming):
   `xcode-select --install` and `brew install nasm pkgconf`.
3. **Icon** (optional): a 1024×1024 PNG at `build/icon.png`; without it the app uses Electron's
   default icon.
4. **Version:** set `version` in `package.json`; it names the installers.

### Mac, for your own Macs

```bash
pnpm install
pnpm dist:mac:local          # Apple silicon
pnpm dist:mac:local:intel    # Intel
```

It's signed ad-hoc (no Apple account needed). On another Mac, open it the first time with
right-click › Open, since macOS warns about apps that aren't notarized. If this Mac already ran
Onda from the source (`pnpm dev`), the installed app asks once for your login password to use
the "Onda Safe Storage" keychain item: choose Always Allow.

### Mac, for other people (signed and notarized)

Needs an Apple Developer account (a Developer ID Application certificate, exported as `.p12`):

```bash
export CSC_LINK=/path/to/certificate.p12 CSC_KEY_PASSWORD=…
export APPLE_ID=you@example.com APPLE_APP_SPECIFIC_PASSWORD=… APPLE_TEAM_ID=…
pnpm dist:mac
```

It then opens on any Mac without a warning. Keep these values in your shell or CI secrets, never
in the repository.

### Windows

- **On a Windows PC** (Node 22 and pnpm installed): `pnpm install`, then `pnpm dist:win`.
- **On a Mac:** the Windows installer tool needs Rosetta on Apple silicon, once
  (`softwareupdate --install-rosetta --agree-to-license`), then `pnpm dist:win`.

Without a code-signing certificate, Windows shows "Windows protected your PC": click More info ›
Run anyway. To sign, set `CSC_LINK` and `CSC_KEY_PASSWORD` to the certificate before building.
Onda hasn't been run on Windows yet: test the first installer on a PC (cameras, desktop audio,
going live) before sharing it.

### All installers at once, on GitHub

`.github/workflows/release.yml` builds the Mac (Apple silicon and Intel) and Windows installers
on GitHub's machines:

1. Add the repository secret `GOOGLE_CLIENT_SECRET` (Settings › Secrets and variables › Actions)
   with the value from `.env.local`. For signed builds, also add `CSC_LINK` (the `.p12`,
   base64-encoded), `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`,
   `APPLE_TEAM_ID`, and for Windows `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`.
2. Push a version tag: `git tag v0.1.0 && git push origin v0.1.0` (or run Actions › Release
   builds › Run workflow, once the workflow is on the default branch).
3. Download the installers from the run's page, under Artifacts.
