import gateUrl from './gate.worklet.js?url';
import { compressorMakeup } from './compressorMakeup';
import { CUT_STAGES, HPF_OFF_HZ, type FilterStage } from './eqFilters';
import { spectrumBands } from './spectrum';
import { EQ_BAND_COUNT } from './mixerModel';
import type { StripParams } from './stripParams';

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

/** The EQ window's analysers: what goes into the EQ and what comes out. */
const SCOPE_FFT = 8192;

/**
 * One mixer channel's sound, in the order the channel window shows it:
 * trim → sync delay → gate → low cut → high cut → six EQ bands → compressor →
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
  /** The low cut's biquads, the high cut's, then the bands. */
  private readonly filters: BiquadFilterNode[];
  private readonly eqIn: AudioNode;
  private readonly eqOut: AudioNode;
  private scope: { pre: AnalyserNode; post: AnalyserNode } | null = null;
  readonly comp: DynamicsCompressorNode;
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
    this.filters = [
      ...Array.from({ length: CUT_STAGES }, () => biquad(ctx, 'highpass', HPF_OFF_HZ, -3)),
      ...Array.from({ length: CUT_STAGES }, () => biquad(ctx, 'lowpass', ctx.sampleRate / 2, -3)),
      ...Array.from({ length: EQ_BAND_COUNT }, () => biquad(ctx, 'peaking', 1000)),
    ];
    this.eqIn = this.filters[0] ?? this.gate;
    this.eqOut = this.filters[this.filters.length - 1] ?? this.gate;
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
      ...this.filters,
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
    const stages = [...p.hpf, ...p.lpf, ...p.bands];
    this.filters.forEach((f, i) => {
      const s = stages[i];
      if (s) this.setStage(f, s, glide);
    });
    glide(this.comp.threshold, p.comp.thresholdDb);
    glide(this.comp.ratio, p.comp.ratio);
    glide(this.comp.knee, p.comp.kneeDb);
    this.comp.attack.setValueAtTime(p.comp.attackSec, t);
    this.comp.release.setValueAtTime(p.comp.releaseSec, t);
    // Less the make-up the compressor node adds by itself (else turning it on is ~10 dB louder).
    glide(
      this.makeup.gain,
      p.makeup / compressorMakeup(p.comp.thresholdDb, p.comp.ratio, p.comp.kneeDb),
    );
    glide(this.fader.gain, p.fader);
    glide(this.panner.pan, p.pan);
    glide(this.toMaster.gain, p.toMaster);
    glide(this.toMonitor.gain, p.toMonitor);
  }

  /** Set a biquad to a stage (its type only when it changes: rare, and the only click). */
  private setStage(
    f: BiquadFilterNode,
    s: FilterStage,
    glide: (p: AudioParam, v: number) => void,
  ): void {
    if (f.type !== s.type) f.type = s.type;
    glide(f.frequency, Math.min(s.hz, this.ctx.sampleRate / 2));
    glide(f.Q, s.q);
    glide(f.gain, s.db);
  }

  /** How much the compressor is turning the sound down now, in dB (0 or less). */
  get reduction(): number {
    return Math.min(0, this.comp.reduction);
  }

  /** Start or stop measuring the spectrum before and after the EQ (the channel window's graph). */
  watch(on: boolean): void {
    if (on === !!this.scope) return;
    if (!on) {
      // Disconnect what feeds them (an analyser has no outputs of its own to cut).
      if (this.scope) {
        this.eqIn.disconnect(this.scope.pre);
        this.eqOut.disconnect(this.scope.post);
      }
      this.scope = null;
      return;
    }
    const make = (): AnalyserNode => {
      const a = this.ctx.createAnalyser();
      a.fftSize = SCOPE_FFT;
      a.smoothingTimeConstant = 0.55;
      a.minDecibels = -120;
      a.maxDecibels = 0;
      return a;
    };
    this.scope = { pre: make(), post: make() };
    this.eqIn.connect(this.scope.pre);
    this.eqOut.connect(this.scope.post);
  }

  /** The spectrum into and out of the EQ, as dB bands (null when not watched). */
  spectrum(buf: Float32Array<ArrayBuffer>): { pre: number[]; post: number[] } | null {
    if (!this.scope) return null;
    const read = (a: AnalyserNode): number[] => {
      a.getFloatFrequencyData(buf);
      return spectrumBands(buf, this.ctx.sampleRate);
    };
    return { pre: read(this.scope.pre), post: read(this.scope.post) };
  }

  dispose(): void {
    this.watch(false);
    for (const n of this.nodes) n.disconnect();
    // Lets the gate's processor end (else it stays alive on the audio thread for the context's life).
    this.gate.port.postMessage({ dispose: true });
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
