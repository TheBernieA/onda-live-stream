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

class StreamMix {
  readonly ctx = new AudioContext({ sampleRate: 48_000, latencyHint: 'interactive' });
  /** Everything ends here: master fader → limiter → tap. */
  readonly master = this.ctx.createGain();
  private readonly limiter = this.ctx.createDynamicsCompressor();
  /** Media (videos, background track, cover music) comes in here, to the Media channel's strip. */
  readonly media = this.ctx.createGain();
  private readonly sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  /** Each channel's output (after its strip), for the visualizer. */
  private readonly outs = new Map<string, AudioNode>();
  private readonly analysers = new WeakMap<AudioNode, AnalyserNode>();

  constructor() {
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

  /** A channel's output, for the visualizer; returns the undo. */
  addOut(id: string, node: AudioNode): () => void {
    this.outs.set(id, node);
    return () => {
      if (this.outs.get(id) === node) this.outs.delete(id);
    };
  }

  /** What the visualizer reads: 'master' (what the stream sends) or a channel; null if absent. */
  analyser(source: string): AnalyserNode | null {
    const node = source === 'master' ? this.limiter : this.outs.get(source);
    return node ? tapOf(this.ctx, node, this.analysers) : null;
  }

  /** Take a media element's sound into the mix (once per element; its volume and mute apply). */
  attach(el: HTMLMediaElement): void {
    if (this.sources.has(el)) return;
    const src = this.ctx.createMediaElementSource(el);
    src.connect(this.media);
    this.sources.set(el, src);
  }
}

/** One analyser per node, made on first use (it only listens: nothing goes on from it). */
export function tapOf(
  ctx: BaseAudioContext,
  node: AudioNode,
  cache: WeakMap<AudioNode, AnalyserNode>,
): AnalyserNode {
  let a = cache.get(node);
  if (!a) {
    a = ctx.createAnalyser();
    a.fftSize = 2048;
    a.smoothingTimeConstant = 0.5;
    node.connect(a);
    cache.set(node, a);
  }
  return a;
}

let mix: StreamMix | null = null;

/** The stream window's mix (made on first use); null anywhere else. */
export function streamMix(): StreamMix | null {
  if (!inStreamWindow) return null;
  mix ??= new StreamMix();
  return mix;
}
