import { execFile, execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, join } from 'node:path';
import { STREAM_ENCODERS } from './types';
import { caFileLoads, usableRoots } from './certificates';
import { colourFilter, videoCodecArgs, type Encoder, type TlsOptions } from './ffmpegArgs';

const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';

/**
 * Where the engine keeps its files and finds the ffmpeg it ships with. Set once at start-up
 * (in Electron: `app.getPath('userData')`, and `process.resourcesPath` when packaged); the
 * engine itself never imports Electron, so it runs in plain Node and in tests.
 */
export interface FfmpegPaths {
  /** A writable folder for the engine's files (the Mac's trusted roots for mbedTLS). */
  dataDir: string;
  /** The folder holding the shipped ffmpeg binary, or null (development without a build). */
  shippedDir: string | null;
}
let paths: FfmpegPaths = { dataDir: process.cwd(), shippedDir: null };
export function configureFfmpeg(p: FfmpegPaths): void {
  paths = p;
  found = null;
}
/** resources/ffmpeg/<this>-<arch>: the folder names the build scripts use. */
const PLATFORM_DIR =
  process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';

/**
 * Each ffmpeg's build configuration, asked once per file. Empty when it can't be asked; that
 * isn't kept, so a computer too busy to answer in time (at start-up, say) is asked again later
 * rather than taken for an ffmpeg that can't stream securely for the whole session.
 */
const confs = new Map<string, string>();

function buildConf(ffmpeg: string): string {
  const known = confs.get(ffmpeg);
  if (known !== undefined) return known;
  try {
    const conf = execFileSync(ffmpeg, ['-hide_banner', '-buildconf'], {
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    confs.set(ffmpeg, conf);
    return conf;
  } catch {
    return '';
  }
}

/**
 * Can this ffmpeg stream over a secure connection (RTMPS: YouTube's and Facebook's usual
 * address)? On a Mac, an ffmpeg built without OpenSSL, GnuTLS, mbedTLS or libtls falls back on
 * Apple's old SecureTransport, whose uploads stall after a few frames: the stream never gets
 * going. Elsewhere the built-in TLS (Windows' Schannel) streams fine.
 */
export function hasGoodTls(ffmpeg: string): boolean {
  if (process.platform !== 'darwin') return true;
  return /--enable-(openssl|gnutls|mbedtls|libtls)\b/.test(buildConf(ffmpeg));
}

/**
 * The Mac's trusted root certificates (Apple's, plus any an administrator added), as a file
 * mbedTLS can read; null if there are none to be had.
 */
function macRoots(): string | null {
  const keychains = [
    '/System/Library/Keychains/SystemRootCertificates.keychain',
    '/Library/Keychains/System.keychain',
  ];
  let pem = '';
  for (const keychain of keychains) {
    try {
      pem += execFileSync('/usr/bin/security', ['find-certificate', '-a', '-p', keychain], {
        encoding: 'utf8',
        timeout: 10_000,
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 8 << 20,
      });
    } catch {
      /* that keychain can't be read: the other may still do */
    }
  }
  const certs = usableRoots(pem);
  if (certs.length === 0) return null;
  try {
    const file = join(paths.dataDir, 'stream-roots.pem');
    writeFileSync(file, `${certs.join('\n')}\n`);
    return file;
  } catch {
    return null;
  }
}

/** Per ffmpeg: how it checks certificates, once settled (an unsettled answer is asked again). */
const tlsSettled = new Map<string, TlsOptions | undefined>();

/**
 * How this ffmpeg checks a secure server's certificate. Onda's Mac build uses mbedTLS,
 * which has no trust store of its own: it's given the Mac's trusted roots (kept current by
 * macOS updates), once ffmpeg is found to accept them. Failing that, it streams without
 * checking, as ffmpeg used to by default, rather than not at all. Other builds use their TLS
 * library's own trust store.
 */
export async function tlsOptionsFor(ffmpeg: string): Promise<TlsOptions | undefined> {
  if (process.platform !== 'darwin') return undefined;
  if (tlsSettled.has(ffmpeg)) return tlsSettled.get(ffmpeg);
  const conf = buildConf(ffmpeg);
  if (!conf) return { verify: false }; // can't tell what it is just now: never refuse to stream
  if (!/--enable-mbedtls\b/.test(conf)) {
    tlsSettled.set(ffmpeg, undefined);
    return undefined;
  }
  const caFile = macRoots();
  const options: TlsOptions =
    caFile && (await caFileLoads(ffmpeg, caFile)) ? { caFile } : { verify: false };
  tlsSettled.set(ffmpeg, options);
  return options;
}

/**
 * Where ffmpeg is: ONDA_FFMPEG if set; else, of the copy shipped with the app
 * (`configureFfmpeg({ shippedDir })`; from the source, resources/ffmpeg/<platform>-<arch>), a
 * system install (Homebrew, /usr/local, PATH) and the `ffmpeg-static`
 * package (development), the first that can stream securely (see hasGoodTls), else the first
 * there is. Null: none, so no streaming or recording.
 */
let found: { env: string | undefined; path: string } | null = null;

export function findFfmpeg(): string | null {
  // Found once (until ONDA_FFMPEG changes); not found is looked for again next time.
  if (found && found.env === process.env.ONDA_FFMPEG) return found.path;
  const own = process.env.ONDA_FFMPEG;
  const candidates: string[] = [];
  // The ffmpeg the app ships; from the source, the one a build prepared in resources/ffmpeg
  // (scripts/prepareFfmpeg.mjs), so what's tested is what ships.
  candidates.push(
    join(
      paths.shippedDir ??
        join(process.cwd(), 'resources', 'ffmpeg', `${PLATFORM_DIR}-${process.arch}`),
      exe,
    ),
  );
  candidates.push(
    '/opt/homebrew/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
    '/usr/bin/ffmpeg',
    ...(process.env.PATH ?? '')
      .split(delimiter)
      .filter(Boolean)
      .map((d) => join(d, exe)),
  );
  try {
    const fromPackage = createRequire(import.meta.url)('ffmpeg-static') as unknown;
    if (typeof fromPackage === 'string') candidates.push(fromPackage);
  } catch {
    /* not installed: fine */
  }
  const existing = [...new Set(candidates)].filter((p) => existsSync(p));
  const path =
    own && existsSync(own) ? own : (existing.find((p) => hasGoodTls(p)) ?? existing[0] ?? null);
  found = path ? { env: own, path } : null;
  return path;
}

/**
 * One answer per ffmpeg (a different binary may differ), asked once. A failed or empty answer
 * (a timeout on a busy start-up, say) isn't kept: the next call asks again, so one slow start
 * doesn't leave the whole run without SRT, hardware encoders or the better AAC.
 */
function askedOnce<T>(
  cache: Map<string, Promise<T>>,
  ffmpeg: string,
  ask: () => Promise<{ value: T; ok: boolean }>,
): Promise<T> {
  const known = cache.get(ffmpeg);
  if (known) return known;
  const asking = ask().then(({ value, ok }) => {
    if (!ok) cache.delete(ffmpeg);
    return value;
  });
  cache.set(ffmpeg, asking);
  return asking;
}

const protocols = new Map<string, Promise<string[]>>();

/** The protocols this ffmpeg can send over: 'rtmp', 'srt', 'udp'… */
export function probeProtocols(ffmpeg: string): Promise<string[]> {
  return askedOnce(
    protocols,
    ffmpeg,
    () =>
      new Promise((resolve) => {
        execFile(ffmpeg, ['-hide_banner', '-protocols'], { timeout: 10_000 }, (err, stdout) => {
          if (err) return resolve({ value: [], ok: false });
          const out = stdout.split(/Output:/i)[1] ?? '';
          const value = out.split(/\s+/).filter(Boolean);
          resolve({ value, ok: value.length > 0 });
        });
      }),
  );
}

const encoders = new Map<string, Promise<{ video: string[]; audio: string[] }>>();

/** The encoders this ffmpeg has, video and audio. */
function probeAll(ffmpeg: string): Promise<{ video: string[]; audio: string[] }> {
  return askedOnce(
    encoders,
    ffmpeg,
    () =>
      new Promise((resolve) => {
        execFile(ffmpeg, ['-hide_banner', '-encoders'], { timeout: 10_000 }, (err, stdout) => {
          if (err) return resolve({ value: { video: [], audio: [] }, ok: false });
          // Lines like " V....D h264_videotoolbox  …" or " A....D aac  …".
          const rows = stdout.split('\n').map((l) => /^\s*([VA])\S*\s+(\S+)/.exec(l));
          const of = (kind: 'V' | 'A'): string[] =>
            rows.flatMap((m) => (m?.[1] === kind && m[2] ? [m[2]] : []));
          const value = { video: of('V'), audio: of('A') };
          resolve({ value, ok: value.video.length > 0 });
        });
      }),
  );
}

/**
 * Does this hardware encoder work on this computer? ffmpeg lists every encoder it was built
 * with: the Windows build has NVENC, Quick Sync, AMF and Media Foundation whatever the graphics
 * card, and each fails to open without its hardware. So a few frames are encoded, with the
 * settings a stream uses. Only a definite failure counts: too slow to answer (a busy computer)
 * leaves it in, and a stream that then fails at start drops it (see streamController).
 */
function encoderWorks(ffmpeg: string, encoder: Encoder): Promise<boolean> {
  const args = [
    '-hide_banner',
    '-nostdin',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=black:s=640x360:r=30',
    '-frames:v',
    '10',
    '-vf',
    colourFilter(encoder),
    ...videoCodecArgs({ encoder, fps: 30, videoKbps: 1000 }),
    '-f',
    'null',
    '-',
  ];
  return new Promise((resolve) => {
    execFile(ffmpeg, args, { timeout: 15_000, windowsHide: true }, (err) => {
      resolve(!err || (err as { killed?: boolean }).killed === true);
    });
  });
}

let working: { ffmpeg: string; list: Promise<string[]> } | null = null;

/** The H.264 encoders this ffmpeg has that work on this computer (tried once, side by side). */
export function probeEncoders(ffmpeg: string): Promise<string[]> {
  if (working?.ffmpeg !== ffmpeg) {
    const list = probeAll(ffmpeg).then(async ({ video }) => {
      const known = video.filter((n): n is Encoder =>
        (STREAM_ENCODERS as readonly string[]).includes(n),
      );
      const ok = await Promise.all(
        known.map((e) => (e === 'libx264' ? Promise.resolve(true) : encoderWorks(ffmpeg, e))),
      );
      return known.filter((_, i) => ok[i]);
    });
    const entry = { ffmpeg, list };
    working = entry;
    // Nothing found (ffmpeg didn't answer): ask again next time rather than keep "none".
    void list.then((found) => {
      if (found.length === 0 && working === entry) working = null;
    });
    return list;
  }
  return working.list;
}

/**
 * The AAC encoder to use: Apple's (AudioToolbox, macOS) when this ffmpeg has it, which sounds
 * clearly better at stream bitrates (speech sibilance, music); else ffmpeg's own.
 */
export async function probeAacEncoder(ffmpeg: string): Promise<'aac_at' | 'aac'> {
  return (await probeAll(ffmpeg)).audio.includes('aac_at') ? 'aac_at' : 'aac';
}
