import type { ChannelStrip } from '../audio/channelStrip';
import { tapOf } from './streamMix';
/**
 * The studio's own mix, for your eyes and ears only (the stream window makes the stream's): every
 * microphone through its channel strip, read by the mixer's meters, and bus A (your headphones)
 * on the monitoring device while Listen is on. Nothing here reaches the stream.
 */
export interface MeterTap {
  left: AnalyserNode;
  right: AnalyserNode;
}

class StudioMix {
  readonly ctx = new AudioContext({ latencyHint: 'interactive' });
  /** What the stream would hear from these inputs: Master, with its fader. */
  readonly master = this.ctx.createGain();
  /** Bus A: your headphones. Silent unless Listen is on. */
  readonly monitor = this.ctx.createGain();
  /**
   * The media the studio plays (videos, sounds, music), for the Media channel's meter only: you
   * already hear them from their own players, so this never reaches the headphones.
   */
  readonly mediaIn = this.ctx.createGain();
  readonly masterMeter: MeterTap;
  private readonly taps = new Map<string, MeterTap>();
  /** Each sounding channel's strip (the channel window reads its spectrum and compressor). */
  private readonly strips = new Map<string, ChannelStrip>();
  private sink = 'default';

  constructor() {
    const split = this.ctx.createChannelSplitter(2);
    this.masterMeter = { left: this.ctx.createAnalyser(), right: this.ctx.createAnalyser() };
    this.master.connect(split);
    split.connect(this.masterMeter.left, 0);
    split.connect(this.masterMeter.right, 1);
    this.monitor.gain.value = 0;
    this.monitor.connect(this.ctx.destination);
  }

  /**
   * A player's sound into `mediaIn`, as it is (a captured stream ignores the player's volume: the
   * Media strip applies the fader, as in the stream). Returns the detach.
   */
  attachMedia(el: HTMLMediaElement): () => void {
    const capture = (el as HTMLMediaElement & { captureStream?: () => MediaStream }).captureStream;
    if (!capture) return () => undefined;
    const stream = capture.call(el);
    const sources = new Map<string, MediaStreamAudioSourceNode>();
    const add = (t: MediaStreamTrack): void => {
      if (t.kind !== 'audio' || sources.has(t.id)) return;
      const node = this.ctx.createMediaStreamSource(new MediaStream([t]));
      node.connect(this.mediaIn);
      sources.set(t.id, node);
    };
    const added = (e: MediaStreamTrackEvent): void => add(e.track);
    for (const t of stream.getAudioTracks()) add(t);
    stream.addEventListener('addtrack', added);
    return () => {
      stream.removeEventListener('addtrack', added);
      for (const n of sources.values()) n.disconnect();
      for (const t of stream.getTracks()) t.stop();
    };
  }

  meter(id: string): MeterTap | undefined {
    return id === 'master' ? this.masterMeter : this.taps.get(id);
  }

  addMeter(id: string, tap: MeterTap): () => void {
    this.taps.set(id, tap);
    return () => {
      if (this.taps.get(id) === tap) this.taps.delete(id);
    };
  }

  addStrip(id: string, strip: ChannelStrip): () => void {
    this.strips.set(id, strip);
    return () => {
      if (this.strips.get(id) === strip) this.strips.delete(id);
    };
  }

  private readonly analysers = new WeakMap<AudioNode, AnalyserNode>();

  /**
   * What the visualizer reads in the studio: 'master' or a channel's output (there while the
   * mixer makes its sound); null if absent.
   */
  analyser(source: string): AnalyserNode | null {
    const node = source === 'master' ? this.master : this.strips.get(source)?.toMaster;
    return node ? tapOf(this.ctx, node, this.analysers) : null;
  }

  strip(id: string): ChannelStrip | undefined {
    return this.strips.get(id);
  }

  listen(on: boolean, gain: number): void {
    this.monitor.gain.setTargetAtTime(on ? gain : 0, this.ctx.currentTime, 0.02);
  }

  setMasterGain(gain: number): void {
    this.master.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.02);
  }

  /** Headphones on the monitoring device (Settings › Audio). */
  setSink(deviceId: string): void {
    if (deviceId === this.sink) return;
    this.sink = deviceId;
    const ctx = this.ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    void ctx.setSinkId?.(deviceId === 'default' ? '' : deviceId).catch(() => undefined);
  }
}

let mix: StudioMix | null = null;

/** The studio's mix (made on first use). */
export function studioMix(): StudioMix {
  mix ??= new StudioMix();
  return mix;
}

/** A channel's strip in the studio (null while it isn't sounding here). */
export const studioStrip = (id: string): ChannelStrip | undefined => mix?.strip(id);

/** The meter for a channel id ('master' for the stream bus), if it's sounding in the studio. */
export const studioMeter = (id: string): MeterTap | undefined => mix?.meter(id);
