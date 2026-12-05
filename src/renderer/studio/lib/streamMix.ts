import tapUrl from '../../encoder/pcmTap.worklet.js?url';

/**
 * The stream's sound, mixed in the stream window (WebAudio, 48 kHz): microphones, Live's video
 * sound, the background track and the cover's music, through the master fader and limiter, into
 * the PCM tap that hands it to the encoder. Only the stream window has one; the studio plays
 * sound for monitoring only.
 */
import { inStreamWindow } from './streamWindow';
import { compressorMakeup } from '../audio/compressorMakeup';
import { softClipCurve } from '../audio/softClip';

export { inStreamWindow };

/**
 * Media elements load with CORS so WebAudio can hear them: the stream window's mix, and the
 * studio's meters (onda-media allows Onda's own pages).
 */
export const streamMediaProps: { crossOrigin?: 'anonymous' } = { crossOrigin: 'anonymous' };

class StreamMix {
  readonly ctx = new AudioContext({ sampleRate: 48_000, latencyHint: 'interactive' });
  /** Everything ends here: master fader → limiter → tap. */
  readonly master = this.ctx.createGain();
  private readonly limiter = this.ctx.createDynamicsCompressor();
  /** Takes back the make-up gain the limiter node adds by itself (it pushed past the ceiling). */
  private readonly limiterTrim = this.ctx.createGain();
  /** Last resort before the tap: rounds off what the limiter's attack lets past, instead of
   *  the tap's hard clip at full scale. */
  private readonly safety = this.ctx.createWaveShaper();
  /** Media (videos, background track, cover music) comes in here, to the Media channel's strip. */
  readonly media = this.ctx.createGain();
  /** Each channel's output (after its strip), for the visualizer. */
  private readonly outs = new Map<string, AudioNode>();
  private readonly analysers = new WeakMap<AudioNode, AnalyserNode>();

  constructor() {
    this.safety.curve = softClipCurve();
    this.master.connect(this.limiter).connect(this.limiterTrim).connect(this.safety);
    void this.ctx.audioWorklet.addModule(tapUrl).then(() => {
      const tap = new AudioWorkletNode(this.ctx, 'pcm-tap', { channelCount: 2 });
      tap.port.onmessage = (e: MessageEvent<Float32Array>) => window.ondaProgram.pcm(e.data);
      this.safety.connect(tap);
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
    this.limiterTrim.gain.value = 1 / compressorMakeup(l.threshold.value, l.ratio.value, 0);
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
    const node = source === 'master' ? this.safety : this.outs.get(source);
    return node ? tapOf(this.ctx, node, this.analysers) : null;
  }

  /**
   * Take a media element's sound into the mix; returns the detach. Through `captureStream`, not
   * `createMediaElementSource`: the latter ties an element to the audio context for good, so
   * every video that ever left Live stayed in memory with its decoder (measured: 148 nodes per
   * video, never freed, even disconnected and emptied). A captured stream ignores the element's
   * volume and mute, so a gain follows them; its audio track arrives once the file loads (and
   * changes with the file), so tracks are taken as they come.
   */
  attach(el: HTMLMediaElement): () => void {
    const capture = (el as HTMLMediaElement & { captureStream?: () => MediaStream }).captureStream;
    if (!capture) return () => undefined;
    const stream = capture.call(el);
    const gain = this.ctx.createGain();
    gain.connect(this.media);
    const level = (): void => {
      gain.gain.setTargetAtTime(el.muted ? 0 : el.volume, this.ctx.currentTime, 0.01);
    };
    gain.gain.value = el.muted ? 0 : el.volume;
    el.addEventListener('volumechange', level);
    const sources = new Map<string, MediaStreamAudioSourceNode>();
    const add = (t: MediaStreamTrack): void => {
      if (t.kind !== 'audio' || sources.has(t.id)) return;
      const node = this.ctx.createMediaStreamSource(new MediaStream([t]));
      node.connect(gain);
      sources.set(t.id, node);
    };
    const drop = (t: MediaStreamTrack): void => {
      sources.get(t.id)?.disconnect();
      sources.delete(t.id);
    };
    const added = (e: MediaStreamTrackEvent): void => add(e.track);
    const removed = (e: MediaStreamTrackEvent): void => drop(e.track);
    for (const t of stream.getAudioTracks()) add(t);
    stream.addEventListener('addtrack', added);
    stream.addEventListener('removetrack', removed);
    return () => {
      el.removeEventListener('volumechange', level);
      stream.removeEventListener('addtrack', added);
      stream.removeEventListener('removetrack', removed);
      for (const n of sources.values()) n.disconnect();
      sources.clear();
      for (const t of stream.getTracks()) t.stop();
      gain.disconnect();
    };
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
