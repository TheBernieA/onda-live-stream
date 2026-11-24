import gateUrl from './gate.worklet.js?url';
import { EQ_BANDS, type StripParams } from './stripParams';

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

/** The gate's worklet, loaded once per audio context. */
function loadGate(ctx: BaseAudioContext): Promise<void> {
  let p = loaded.get(ctx);
  if (!p) {
    p = ctx.audioWorklet.addModule(gateUrl);
    loaded.set(ctx, p);
  }
  return p;
}

/** Smoothing for every change, so a fader move or a switch never clicks. */
const GLIDE = 0.02;

/**
 * One mixer channel's sound, in the order the processing popup shows it:
 * trim → sync delay → gate → low cut → EQ (low shelf, mid bell, high shelf) → compressor →
 * make-up → fader → pan, then the sends (stream, headphones) and a stereo meter tap.
 * Used by the stream window (what viewers hear) and the studio (meters and headphones).
 */
export class ChannelStrip {
  readonly input: GainNode;
  /** After the fader and pan, before the sends: the meter reads here. */
  readonly meter: { left: AnalyserNode; right: AnalyserNode };
  readonly toMaster: GainNode;
  readonly toMonitor: GainNode;
  private readonly delay: DelayNode;
  private readonly gate: AudioWorkletNode;
  private readonly lowCut: BiquadFilterNode;
  private readonly low: BiquadFilterNode;
  private readonly mid: BiquadFilterNode;
  private readonly high: BiquadFilterNode;
  private readonly comp: DynamicsCompressorNode;
  private readonly makeup: GainNode;
  private readonly fader: GainNode;
  private readonly panner: StereoPannerNode;
  private readonly nodes: AudioNode[];

  static async create(ctx: BaseAudioContext): Promise<ChannelStrip> {
    await loadGate(ctx);
    return new ChannelStrip(ctx);
  }

  private constructor(private readonly ctx: BaseAudioContext) {
    this.input = ctx.createGain();
    this.delay = ctx.createDelay(1.05);
    this.gate = new AudioWorkletNode(ctx, 'onda-gate');
    this.lowCut = biquad(ctx, 'highpass', 10, 0.707);
    this.low = biquad(ctx, 'lowshelf', EQ_BANDS.lowHz);
    this.mid = biquad(ctx, 'peaking', EQ_BANDS.midHz, EQ_BANDS.midQ);
    this.high = biquad(ctx, 'highshelf', EQ_BANDS.highHz);
    this.comp = ctx.createDynamicsCompressor();
    this.makeup = ctx.createGain();
    this.fader = ctx.createGain();
    this.panner = ctx.createStereoPanner();
    this.toMaster = ctx.createGain();
    this.toMonitor = ctx.createGain();
    const split = ctx.createChannelSplitter(2);
    this.meter = { left: analyser(ctx), right: analyser(ctx) };

    const chain: AudioNode[] = [
      this.input,
      this.delay,
      this.gate,
      this.lowCut,
      this.low,
      this.mid,
      this.high,
      this.comp,
      this.makeup,
      this.fader,
      this.panner,
    ];
    chain.reduce((a, b) => a.connect(b));
    this.panner.connect(this.toMaster);
    this.panner.connect(this.toMonitor);
    this.panner.connect(split);
    split.connect(this.meter.left, 0);
    split.connect(this.meter.right, 1);
    this.nodes = [
      ...chain,
      this.toMaster,
      this.toMonitor,
      split,
      this.meter.left,
      this.meter.right,
    ];
  }

  apply(p: StripParams): void {
    const t = this.ctx.currentTime;
    const glide = (param: AudioParam, v: number): void => {
      param.setTargetAtTime(v, t, GLIDE);
    };
    glide(this.input.gain, p.trim);
    glide(this.delay.delayTime, p.delaySec);
    this.gate.parameters.get('threshold')?.setValueAtTime(p.gateDb, t);
    glide(this.lowCut.frequency, p.lowCutHz);
    glide(this.low.gain, p.lowDb);
    glide(this.mid.gain, p.midDb);
    glide(this.high.gain, p.highDb);
    glide(this.comp.threshold, p.comp.thresholdDb);
    glide(this.comp.ratio, p.comp.ratio);
    glide(this.comp.knee, p.comp.kneeDb);
    this.comp.attack.setValueAtTime(p.comp.attackSec, t);
    this.comp.release.setValueAtTime(p.comp.releaseSec, t);
    glide(this.makeup.gain, p.makeup);
    glide(this.fader.gain, p.fader);
    glide(this.panner.pan, p.pan);
    glide(this.toMaster.gain, p.toMaster);
    glide(this.toMonitor.gain, p.toMonitor);
  }

  dispose(): void {
    for (const n of this.nodes) n.disconnect();
  }
}

function biquad(
  ctx: BaseAudioContext,
  type: BiquadFilterType,
  hz: number,
  q = 1,
): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  f.gain.value = 0;
  return f;
}

function analyser(ctx: BaseAudioContext): AnalyserNode {
  const a = ctx.createAnalyser();
  a.fftSize = 1024;
  return a;
}
