import { useEffect } from 'react';
import { dbToGain } from '../audio/levels';
import type { Channel } from '../audio/mixerModel';
import { anySolo, stripParams } from '../audio/stripParams';
import { captureMic, useChannelStrip } from '../audio/useChannelStrip';
import { studioMix } from '../lib/studioMix';
import { useMixerStore } from '../state/mixer';
import { usePrefsStore } from '../state/prefs';

/**
 * The mixer's inputs as the studio hears them (while the mixer is on screen): each microphone
 * through the same strip as the stream, for the meters, and bus A to your headphones when
 * Listen is on. Solo narrows the headphones to the soloed channels.
 */
export function StudioSound() {
  const channels = useMixerStore((s) => s.channels);
  const master = useMixerStore((s) => s.master);
  const listening = useMixerStore((s) => s.listening);
  const sink = usePrefsStore((s) => s.monitorDeviceId);
  const solo = anySolo(channels);

  useEffect(() => {
    const mix = studioMix();
    mix.setMasterGain(master.muted ? 0 : dbToGain(master.volumeDb));
  }, [master]);
  useEffect(() => {
    const mix = studioMix();
    mix.setSink(sink);
    mix.listen(listening, 1);
    if (listening) void mix.ctx.resume();
  }, [listening, sink]);

  return channels
    .filter((c) => c.kind === 'mic')
    .map((c) => <StudioStrip key={c.id} channel={c} solo={solo} />);
}

function StudioStrip({ channel, solo }: { channel: Channel; solo: boolean }) {
  const { id, deviceId, denoise } = channel;
  const mix = studioMix();
  useChannelStrip(mix.ctx, `${deviceId}|${denoise}`, stripParams(channel, solo), (s) => {
    s.toMaster.connect(mix.master);
    s.toMonitor.connect(mix.monitor);
    const unmeter = mix.addMeter(id, s.meter);
    const stop = captureMic(mix.ctx, deviceId, denoise, s.input);
    return () => {
      stop();
      unmeter();
      s.toMaster.disconnect();
      s.toMonitor.disconnect();
    };
  });
  return null;
}
