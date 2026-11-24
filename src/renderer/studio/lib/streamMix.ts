import tapUrl from '../../encoder/pcmTap.worklet.js?url';

/**
 * The stream's sound, mixed in the stream window (WebAudio, 48 kHz): microphones, Live's video
 * sound, the background track and the cover's music, through the master fader and limiter, into
 * the PCM tap that hands it to the encoder. Only the stream window has one; the studio plays
 * sound for monitoring only.
 */
export const inStreamWindow =
  typeof document !== 'undefined' && document.documentElement.classList.contains('program');

/** Media elements whose sound the stream mix takes: they load with CORS so WebAudio can hear them. */
export const streamMediaProps: { crossOrigin?: 'anonymous' } = inStreamWindow
  ? { crossOrigin: 'anonymous' }
  : {};

export const dbToGain = (db: number | null): number => (db === null ? 0 : 10 ** (db / 20));

class StreamMix {
  readonly ctx = new AudioContext({ sampleRate: 48_000, latencyHint: 'interactive' });
  /** Everything ends here: master fader → limiter → tap. */
  readonly master = this.ctx.createGain();
  private readonly limiter = this.ctx.createDynamicsCompressor();
  /** Media (videos, background track, cover music) comes in here: the mixer's Media channel. */
  readonly media = this.ctx.createGain();
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

  constructor() {
    this.media.connect(this.master);
    this.master.connect(this.limiter);
    void this.ctx.audioWorklet.addModule(tapUrl).then(() => {
      const tap = new AudioWorkletNode(this.ctx, 'pcm-tap', { channelCount: 2 });
      tap.port.onmessage = (e: MessageEvent<Float32Array>) => window.ondaProgram.pcm(e.data);
      this.limiter.connect(tap);
      // Pulled by the output so it runs (the window itself is muted: nothing is heard).
      tap.connect(this.ctx.destination);
    });
    void this.ctx.resume();
  }

  /** The master fader and limiter (Settings › mixer). */
  setMaster(o: { gain: number; limiter: { on: boolean; ceilingDb: number } }): void {
    this.master.gain.setTargetAtTime(o.gain, this.ctx.currentTime, 0.02);
    const l = this.limiter;
    l.threshold.value = o.limiter.on ? o.limiter.ceilingDb : 0;
    l.ratio.value = o.limiter.on ? 20 : 1;
    l.knee.value = 0;
    l.attack.value = 0.003;
    l.release.value = 0.1;
  }

  /** Take a media element's sound into the mix (once per element; its volume and mute apply). */
  attach(el: HTMLMediaElement): void {
    if (this.sources.has(el)) return;
    const src = this.ctx.createMediaElementSource(el);
    src.connect(this.media);
    this.sources.set(el, src);
  }
}

let mix: StreamMix | null = null;

/** The stream window's mix (made on first use); null anywhere else. */
export function streamMix(): StreamMix | null {
  if (!inStreamWindow) return null;
  mix ??= new StreamMix();
  return mix;
}
