# The streaming engine

How Onda gets a picture and sound from the computer to YouTube, Twitch, Facebook, any RTMP(S)
service, a direct SRT/UDP receiver and a recording file, and stays live while doing it. This is
the design proven in Lampstand (stable on Windows and macOS, measured below); the code in
`src/engine/` is ported from it unchanged except for names and Electron paths. Lampstand's own
write-up, with its history, is in `reference/lampstand/streaming.md`.

## The shape

```
 scene page (offscreen BrowserWindow, draws the picture, mixes the sound)
    │ paint → GPU texture                         │ AudioWorklet → stereo f32 PCM (~11 ms batches)
    ▼                                             ▼
 main: session controller ──────────────────────────────────────────────▶ ffmpeg
    GPU pipeline: texture → encoding page → WebCodecs H.264 (hardware)       │ -c:v copy (GPU) or encode (CPU)
                  → AVCC frames → FLV tags with real timestamps → stdin      │ AAC from fd 3
    CPU pipeline: BGRA frame → frame pump (wall clock) → stdin               ▼
                                                                    tee ─┬─▶ RTMP(S) destination(s) (FLV)
                                                                         ├─▶ SRT / UDP direct links (MPEG-TS)
                                                                         └─▶ recording.mp4 (fragmented, own FIFO)
```

ffmpeg is a separate program (not linked): one encode, sent everywhere by the `tee` muxer, each
destination `onfail=ignore` so one failing never stops the others.

## Two pipelines

**GPU (default where available).** The scene window renders offscreen with
`webPreferences.offscreen.useSharedTexture`, so each picture stays on the graphics card. Main
imports the texture (`sharedTexture.importSharedTexture`) and sends it to the encoding page and to
any watching preview (`sendSharedTexture`) as a `VideoFrame` — `src/electron/textureRelay.ts`.
The page's `StreamEncoder` (`src/renderer/encoder/`) encodes on a steady frame clock with
**WebCodecs `VideoEncoder`, hardware H.264** (VideoToolbox on macOS, Media Foundation on
Windows), in **its own worker thread** so drawing never makes a frame late. Encoded AVCC chunks go
to main, which wraps each as an **FLV video tag carrying its real timestamp** (`flv.ts`) and writes
it to ffmpeg, which only packages it (`-c:v copy`). Nothing is copied to the CPU.

- Real timestamps, not frame counting: ffmpeg starts at once and never guesses; a skipped frame
  is a gap in time, not a permanent shift of picture against sound.
- A keyframe every 2 s of stream time, even when that tick's frame was skipped.
- Main holds at most one picture while the last is still on its way (the window paints only on
  change), so the encoder always gets the newest picture.
- The frame clock and the sound clock both start when the encoder produces its first frame, so
  encoder warm-up never shifts the sync.
- Used when `sharedTexture` exists, the page reports hardware support for the size and rate
  (`VideoEncoder.isConfigSupported`), the encoder setting is Automatic, and
  `ONDA_STREAM_PIPELINE` isn't `cpu`. If the hardware encoder fails mid-stream, the session
  continues on the CPU pipeline (the recording continues as part 2).

**CPU (fallback).** Main reads each painted frame into memory (one BGRA buffer, the only frame
kept) and the **frame pump** (`framePump.ts`) writes it to ffmpeg on wall-clock time; ffmpeg
converts and encodes. After a late tick it writes every frame that was due (the same buffer, no
copies) and aims the next tick at the next frame's time. If more than 3 frames are waiting in the
pipe, the frame is *owed* and written later as a repeat, a few per tick: ffmpeg times raw video by
counting frames, so skipping one would put the picture ahead of the sound for good.

Measured at 1080p60 on an M-series Mac (30 s, a playing video and a camera picture-in-picture):

|     | ffmpeg CPU | app CPU | fps  | dropped | A/V drift |
| --- | ---------- | ------- | ---- | ------- | --------- |
| GPU | 0.5 %      | 7.6 %   | 60.0 | 0       | +2 ms     |
| CPU | 33.1 %     | 9.9 %   | 61.6 | 45      | −24 ms    |

At 720p30: GPU 0.3 % (0 dropped); CPU 10 %. The CPU pipeline's cost is moving ~500 MB/s of raw
frames at 1080p60 and converting them.

## Picture and colour

BGRA becomes **BT.709, limited range**, converted accurately (`accurate_rnd`) and labelled
(`setparams`) — `colourFilter` in `ffmpegArgs.ts`. Services and players assume BT.709 for HD;
ffmpeg's default would be BT.601 and untagged. GPU-pipeline frames come out of Chromium already
BT.709 and tagged. Hardware encoders get NV12.

## Sound

The scene page mixes the stream's sound in WebAudio and an `AudioWorklet`
(`src/renderer/encoder/pcmTap.worklet.js`) sends ~11 ms batches (512 samples) of interleaved stereo
float32 at 48 kHz, clipped at full scale. Main writes them to ffmpeg's fd 3 through the
**audio clock** (`audioClock.ts`):

- Sound is timed by counting samples, so it's kept to the wall clock both ways: silence fills a
  gap; a batch that arrives after its gap was already filled is dropped.
- The sound card's clock drifts from the computer's (tens of ppm). Past 40 ms each batch is
  nudged by one sample (0.2 %, inaudible), so a long stream never reaches a dropped batch or a
  burst of silence.
- Up to 3 s of sound may wait in ffmpeg's pipe during a stall (longer than video is allowed), so
  it arrives late but whole instead of becoming silence.
- `soundWatch.ts`: live but no sound for 15 s → status `silent` (warn the creator).
- WebAudio only gets the sound of media it may *read*: custom media schemes must be CORS-enabled
  and media elements feeding the mix need `crossOrigin = 'anonymous'`. Build the worklet as a real
  file (Vite `?url&no-inline`); inlined as a `data:` URL, the security policy refuses it.

## Encoding

`buildArgs` (`ffmpegArgs.ts`): H.264 High + AAC, keyframe every 2 s, a one-second rate buffer;
`tee` to every destination (FLV for RTMP(S); MPEG-TS for direct links, each sound frame sent at
once) and to the recording (fragmented MP4: playable after a crash) through its own queue
(`use_fifo`) so a slow disk never holds up the live outputs. AAC is Apple's (`aac_at`) where
ffmpeg has it (clearly better at stream bitrates), else ffmpeg's own. Low delay throughout:
`flush_packets`, `tcp_nodelay`, half-second input queues.

**Encoder choice** (CPU pipeline / ffmpeg encodes): `h264_videotoolbox` (macOS), `h264_nvenc`,
`h264_qsv`, `h264_amf`, `h264_mf` (Windows Media Foundation: whatever the driver offers),
else `libx264` (veryfast, zerolatency). ffmpeg lists every encoder it was built with (the Windows
build has all four hardware ones on any PC), so `probeEncoders` (`ffmpeg.ts`) tries each once with
a few test frames at the stream's settings. Hardware encoders run with no B-frames and no frame
queueing (NVENC `zerolatency`, Quick Sync `async_depth 1`). One that still fails at start
(`encoderFailed`) is dropped for the session and libx264 takes over.

## Performance modes

`performance.ts`: Light (960×540, x264 superfast, 2 Mb/s), Balanced (720p30, 3.5 Mb/s), Quality
(1080p30, 6 Mb/s), Custom. Auto uses the benchmark (`benchmark.ts`: a 4-second test encode per
mode, needing 1.7–2.2× real time) or else cores, memory and whether there's a hardware encoder.
While live, health (CPU, memory, fps, bitrate, speed) is sampled every 2 s (`health.ts`); if it
can't keep up for 15 s, suggest Light (`isStruggling`).

## Staying live

**Backlog (GPU pipeline).** ffmpeg's input queues are ~0.5 s. Main measures video waiting for
ffmpeg *in seconds* (`backlog.ts` — bytes can't say, a still scene is tiny). Past **1.2 s** it skips
to the next keyframe (the picture jumps; the stream doesn't fall behind live for good). It resumes,
asking for one keyframe, only once under **0.3 s** is waiting.

**Adaptive bitrate (GPU pipeline)** — `bitrate.ts`. Once a second, from ffmpeg's progress, it
reads how far behind live the stream leaves. A real dip (past 1.2 s twice in a row, past 2 s, or
the delay climbing ≥ 0.4 s/s from an already-late reading) lowers the hardware encoder's bitrate on
the fly (WebCodecs `configure`, from a keyframe, no restart) to 75 % of the rate it's set to (60 %
when the delay climbs ≥ 0.5 s/s), again every 4 s while still behind and not falling. A single
spike changes nothing. It never works from one second's byte count: that reads low mid-dip (the
feed holds frames back) and on a still picture (the encoder sends far under its rate). Measured on
a ~2.8 Mb/s home upload, the old rule (60 % of that count, no ceiling) ran a sawtooth 500 ↔ 3500
kb/s every two minutes; replayed on the same pattern, this stays between ~1800 and ~3000. Live
again: climbs ×1.15 every 10 s. Choking within 45 s of a raise caps climbing at the rate before that
raise for 5 minutes, then it probes above in steps of 5 % of the target every 30 s; choking at a
rate held for a while (a network dip) climbs straight back to it. Over 3 s behind for 3 readings
after lowering, and not draining fast enough to clear within 15 s: reconnect (rate-limited, a step
lower) to throw the OS-buffered backlog away — but only if the servers answer. Held at half the
mode's bitrate or less for 30 s → suggest Light (540p looks better than 1080p at ~1 Mb/s).
Measured on a 1 Mb/s link at 1080p30: without it, 17 s behind in a minute and 39 s of sound lost;
with it, live again within ~25 s, sound intact and in sync within 35 ms.

**Recovery.** ffmpeg stopping on its own restarts after 2, 5, 10, 20… s (10 tries; the count resets
after a steady minute live). A recording continues as "part 2".

**Network drops.** Once a destination has been live, a lost connection doesn't end the stream:
status Reconnecting, and a quiet check (after 1, 2, 3, then every 5 s) whether the dropped
destinations' servers answer — a TCP connect to host:port, never the key (`reachability.ts`). Only
then is the encoder restarted. A restart that reaches the server but still doesn't get through waits
longer (5, 10, 20, 30 s). Destinations still on air are never checked or counted as down. After 10
minutes the ones that couldn't come back are marked failed; a recording or other destination carries
on (nothing left: the stream ends with the reason). A wrong address or key at the first start fails
at once (after trying the service's other ingest address once).

**Silent drops** (pulled cable, Wi-Fi gone) close nothing; ffmpeg alone would wait minutes. Each
RTMP(S) output gets `rw_timeout` 5 s (`STALLED_WRITE_US`) and a send buffer of ~1 s of its bitrate
(`sendBufferBytes`), so a dead connection fails within ~10–25 s like any other and reconnects.

**Stuck first start.** Not on air 15 s after a first start → try the service's other address
(e.g. YouTube's plain RTMP ingest) at once instead of waiting ~30 s for ffmpeg to give up.

**On air.** A stream counts as having been on air (so a later drop is an outage, reconnected
quietly, not a failed start) only after 10 s live (`ON_AIR_MS`, `engine/pipeline.ts`). Stream
outputs write through a queue (`use_fifo`), so ffmpeg's clock runs even while a server never
answers; such a connection times out within 5 s (`STALLED_WRITE_US`). Measured against a local
server that accepts and never answers: before, "live" at once and a reconnect every 6 s forever;
now restarts with backoff and the stuck-start switch at 15 s.

**LIVE means a server answered.** ffmpeg runs at `-loglevel level+verbose`; the session reads
one verbose line, `Successfully connected to <address> port <n>` (`parseConnected`), and drops
the rest of verbose (`splitLevel`), so the log and the failure parsers see what they saw at info.
A stream goes LIVE only once ffmpeg's clock passes 1 s and a stream server has answered (direct
SRT/UDP links and recording count at once: nothing answers there). Each channel turns ok when
its own server answers (matched by port and address; ffmpeg reports the IP, so the name is
resolved too), or when every server has. Local server: LIVE at 1.3 s; one that never answers:
stays Connecting until it times out.

**Upload guard vs adaptive bitrate.** The GPU pipeline changes the encoder's bitrate on the fly
(above); the CPU pipeline can't, so `uploadGuard.ts` restarts ffmpeg lower instead. A session uses
one or the other, never both. The bitrate controller's floor is 12 % of each mode's bitrate (at
least 500 kb/s); a lighter mode starts no higher than what the upload was carrying.

## Secure streaming (RTMPS) on the Mac

`ffmpeg-static`'s Mac builds have no TLS library, so ffmpeg falls back on Apple's SecureTransport,
whose RTMPS uploads **stall after a few frames**. Onda's Mac ffmpeg (`scripts/buildFfmpegMac.sh`,
ffmpeg 9.0.2 + mbedTLS 3.6.8 + x264, GPL v3) fixes that. mbedTLS has no trust store: the app writes
the Mac's trusted roots (system + admin-added) to a file, keeping only the kinds mbedTLS reads
(`usableRoots`: one unreadable cert makes ffmpeg refuse the whole file), checks offline that ffmpeg
accepts it (`caFileLoads`: a local listener that hangs up), and passes it as `ca_file`
(`tlsOptionsFor`). Failing that, it streams without checking certificates rather than not at all.
Windows uses ffmpeg 9.0.2 (Gyan's build; Schannel TLS works).

ffmpeg is found in this order (`findFfmpeg`): `ONDA_FFMPEG`; the shipped copy
(`configureFfmpeg({ shippedDir })`, from the source `resources/ffmpeg/<platform>-<arch>`); system
installs (Homebrew, /usr/local, PATH); `ffmpeg-static` — preferring one that can stream securely
(`hasGoodTls`).

## Destinations and keys

- RTMP(S) services: the key goes after the ingest address (`destinationUrl`). Only `rtmp://` and
  `rtmps://` are accepted (`isStreamUrl`); keys are cleaned of pasted junk (`cleanStreamKey`) and
  checked for the service's shape (`plausibleKey`) with messages that say what was pasted wrong.
- Direct links: `srt://host:port` (needs an ffmpeg with SRT; `probeProtocols`) or `udp://host:port`
  (same network only), MPEG-TS beside the RTMP outputs, same encode. Measured 0.2–0.4 s glass to
  glass over UDP.
- Keys live in the OS keychain/DPAPI (Electron `safeStorage`), never in settings, never logged
  (`redactKeys` on every ffmpeg line), never sent back to a window: a UI can only set, forget, or
  ask whether one is saved.

## Delay

About **0.2 s** glass to glass from a change on screen to a decoded frame at a local RTMP server
(1080p30 and 1080p60). Everything after that is the service's: YouTube ~15–30 s Normal, 5–10 s
Low, 2–5 s Ultra low. Sub-second needs SRT/WebRTC/NDI to a receiver you run.

## Measuring it

Lampstand's harnesses are in `reference/lampstand/e2e/` (Playwright + Electron): `reconnect.spec.ts`
(drops, silent drops through a freezing proxy), `latency.spec.ts` (local RTMP server, arrival vs
timestamp; `scripts/throttle.py` simulates a slow uplink), `glass.spec.ts` (glass to glass),
`perf.spec.ts` (CPU, fps, drops, A/V drift). A local RTMP server is just `ffmpeg -listen 1 -i
rtmp://127.0.0.1:PORT/live/x …`.
