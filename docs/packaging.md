# Making installers

Onda is packaged with electron-builder (`electron-builder.yml`), as Lampstand is. A Mac gets a
`.dmg` (and a `.zip`), Windows a `Onda Setup <version>.exe`. The easiest way to get all of them
is GitHub (below); each can also be built by hand.

## Before the first build

1. **ffmpeg** (streaming and recording) is automatic: every `pnpm dist:*` script first puts the
   platform's ffmpeg in `resources/ffmpeg/<os>-<arch>/` (`scripts/prepareFfmpeg.mjs`), and the
   installer carries it.
   - **Mac:** Onda's own build (`scripts/buildFfmpegMac.sh`: ffmpeg with mbedTLS for secure
     streaming, VideoToolbox and AudioToolbox, libx264), made the first time and kept. Needs
     `xcode-select --install` and `brew install nasm pkgconf`.
   - **Windows:** ffmpeg 9 (Gyan's build), downloaded once from its pinned release and checked
     against its SHA-256. Works from any computer.
   - These ffmpeg builds are GPL: the installers ship their `LICENSE` and `SOURCES` files.
2. **Google sign-in** (YouTube): the build bakes in `MAIN_VITE_GOOGLE_CLIENT_SECRET` from
   `.env.local` (see `.env.example`). Google treats an installed app's client secret as not
   secret, so that is normal; the file itself is never committed.
3. **Icon** (optional): put a 1024×1024 PNG at `build/icon.png`; electron-builder makes the
   Mac and Windows icons from it. Without it the installers use Electron's default icon.
4. **Version**: `version` in `package.json` names the installers (`release/<version>/`).

## On your Mac, for your own computers

```sh
pnpm install
pnpm dist:mac:local          # this Mac's kind (Apple silicon here)
pnpm dist:mac:local:intel    # an Intel Mac's
```

You get `Onda-<version>-arm64.dmg` (and a `.zip`) in `release/<version>/`. It's signed
"ad-hoc" (no Apple account needed): enough for this Mac. On another Mac, the first time,
right-click the app › Open (or System Settings › Privacy & Security › Open Anyway): macOS warns
about apps that aren't notarized.

**The keychain question:** Onda keeps stream keys and sign-ins encrypted with a key in your Mac
keychain ("Onda Safe Storage"). On a Mac that already ran Onda from the source (`pnpm dev`), or
an earlier ad-hoc build, the installed app is signed differently, so macOS asks once for your
login password to let it use that key ("Always Allow" ends the question; "Deny" means it can't
read the keys saved before). A notarized build signed with the same Developer ID keeps access
from one version to the next; ad-hoc builds may ask again after each update. A Mac that never
ran Onda isn't asked.

## For other people: signed and notarized (Mac)

Needs an Apple Developer account (a Developer ID Application certificate). Export the
certificate as a `.p12`, then:

```sh
export CSC_LINK=/path/to/certificate.p12 CSC_KEY_PASSWORD=…
export APPLE_ID=you@example.com APPLE_APP_SPECIFIC_PASSWORD=… APPLE_TEAM_ID=…
pnpm dist:mac
```

The app is signed with the hardened runtime and notarized, so it opens on any Mac without a
warning. Never commit these values; keep them in your shell or in CI secrets.

## Windows

**On a Windows PC** (Node 22 and pnpm installed): `pnpm install`, then `pnpm dist:win`.

**From a Mac:** `pnpm-workspace.yaml` also installs the Windows native libraries, so a Mac can
build it too, but its installer tool (NSIS) is an Intel program: an Apple-silicon Mac needs
Rosetta once (`softwareupdate --install-rosetta --agree-to-license`), then `pnpm dist:win`.

Unsigned installers make Windows SmartScreen warn ("Windows protected your PC" › More info ›
Run anyway). To sign, set `CSC_LINK` and `CSC_KEY_PASSWORD` to a code-signing certificate before
building.

Onda hasn't been run on Windows yet: test the first installer on a PC (cameras, desktop audio,
the GPU encoder, going live) before giving it to anyone. See TODO.md › Windows.

## All three on GitHub

`.github/workflows/release.yml` builds Mac (Apple silicon and Intel) and Windows installers on
GitHub's machines, each with its own ffmpeg. Start it by pushing a version tag
(`git tag v0.1.0 && git push origin v0.1.0`), or from Actions › Release builds › Run workflow
once the workflow is on the default branch. The installers are under Artifacts on the run's
page.

Repository secrets (Settings › Secrets and variables › Actions):

- `GOOGLE_CLIENT_SECRET`: Google sign-in (the value in `.env.local`). Without it the builds work
  but YouTube sign-in doesn't.
- `FACEBOOK_APP_ID`, `FACEBOOK_CLIENT_TOKEN`: Facebook sign-in (the values in `.env.local`).
  Without them the builds work but Facebook sign-in doesn't. Never the App Secret.
- For signed Mac builds: `CSC_LINK` (the .p12, base64-encoded), `CSC_KEY_PASSWORD`, `APPLE_ID`,
  `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. Without them the Mac builds are ad-hoc signed.
- For a signed Windows build: `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`.
