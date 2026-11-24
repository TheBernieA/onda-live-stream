import { useEffect } from 'react';
import type { Channel } from '../audio/mixerModel';
import { rawInput } from '../lib/devices';
import { dbToGain, streamMix } from '../lib/streamMix';
import { useMixerStore } from '../state/mixer';
import { BackgroundAudio } from '../shell/BackgroundAudio';
import { CoverMusic } from '../cover/CoverMusic';

/**
 * The stream's sound in the stream window: each microphone on the master bus at its fader,
 * trim, pan and mute; the Media channel's fader on videos and music; the master fader and
 * limiter. The background track and cover music play here too, into the mix.
 */
export function ProgramSound() {
  const channels = useMixerStore((s) => s.channels);
  const master = useMixerStore((s) => s.master);
  const media = channels.find((c) => c.kind === 'media');

  useEffect(() => {
    streamMix()?.setMaster({
      gain: master.muted ? 0 : dbToGain(master.volumeDb),
      limiter: master.limiter,
    });
  }, [master]);

  useEffect(() => {
    const mix = streamMix();
    if (!mix) return;
    const g = !media
      ? 1
      : media.muted || !media.buses.master
        ? 0
        : dbToGain(media.volumeDb) * dbToGain(media.trimDb);
    mix.media.gain.setTargetAtTime(g, mix.ctx.currentTime, 0.02);
  }, [media]);

  const mics = channels.filter((c) => c.kind === 'mic');
  return (
    <>
      {mics.map((c) => (
        <MicInput key={`${c.id}|${c.deviceId}`} channel={c} />
      ))}
      <BackgroundAudio />
      <CoverMusic />
    </>
  );
}

/** One microphone into the mix: captured raw (the mixer does the shaping), fader, trim, pan. */
function MicInput({ channel }: { channel: Channel }) {
  const { deviceId } = channel;
  const key = `${channel.id}|${deviceId}`;
  const gain =
    channel.muted || !channel.buses.master
      ? 0
      : dbToGain(channel.volumeDb) * dbToGain(channel.trimDb);
  const pan = channel.pan;

  // The capture and its nodes, for as long as the channel has this device.
  useEffect(() => {
    const mix = streamMix();
    if (!mix) return;
    const fader = mix.ctx.createGain();
    const panner = mix.ctx.createStereoPanner();
    fader.connect(panner).connect(mix.master);
    nodes.set(key, { fader, panner });
    let stream: MediaStream | null = null;
    let alive = true;
    navigator.mediaDevices.getUserMedia(rawInput(deviceId)).then(
      (s) => {
        if (!alive) {
          for (const t of s.getTracks()) t.stop();
          return;
        }
        stream = s;
        mix.ctx.createMediaStreamSource(s).connect(fader);
      },
      () => undefined, // no microphone (or no access): this channel stays silent
    );
    return () => {
      alive = false;
      for (const t of stream?.getTracks() ?? []) t.stop();
      panner.disconnect();
      fader.disconnect();
      nodes.delete(key);
    };
  }, [deviceId, key]);

  useEffect(() => {
    const mix = streamMix();
    const n = nodes.get(key);
    if (!mix || !n) return;
    n.fader.gain.setTargetAtTime(gain, mix.ctx.currentTime, 0.02);
    n.panner.pan.setTargetAtTime(pan, mix.ctx.currentTime, 0.02);
  }, [key, gain, pan]);
  return null;
}

const nodes = new Map<string, { fader: GainNode; panner: StereoPannerNode }>();
