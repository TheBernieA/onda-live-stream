import { useEffect, useState } from 'react';
import { dbToGain } from '../audio/levels';
import type { Channel } from '../audio/mixerModel';
import { anySolo, stripParams } from '../audio/stripParams';
import {
  captureDesktop,
  captureMic,
  useChannelStrip,
  useRecapture,
} from '../audio/useChannelStrip';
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
  const desktopProblem = useMixerStore((s) => s.desktopProblem);
  // Coming back (e.g. from System Settings) after desktop audio was refused: try again.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (desktopProblem !== 'permission') return;
    const retry = (): void => setAttempt((n) => n + 1);
    window.addEventListener('focus', retry);
    return () => window.removeEventListener('focus', retry);
  }, [desktopProblem]);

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
    .filter((c) => c.kind === 'mic' || c.kind === 'desktop' || c.kind === 'media')
    .map((c) => (
      <StudioStrip
        key={c.id}
        channel={c}
        solo={solo}
        attempt={c.kind === 'desktop' ? attempt : 0}
      />
    ));
}

function StudioStrip({
  channel,
  solo,
  attempt,
}: {
  channel: Channel;
  solo: boolean;
  /** Bumped to capture again (desktop audio after a refusal). */
  attempt: number;
}) {
  const { id, deviceId, denoise } = channel;
  const mix = studioMix();
  const micBack = useRecapture();
  const key = `${deviceId}|${denoise}|${attempt}|${micBack.attempt}`;
  useChannelStrip(mix.ctx, key, stripParams(channel, solo), (s) => {
    s.toMaster.connect(mix.master);
    const unmeter = mix.addMeter(id, s.meter);
    const unstrip = mix.addStrip(id, s);
    // Media: the players are heard already (at the faders' level); this strip only meters them.
    if (channel.kind === 'media') {
      mix.mediaIn.connect(s.input);
      return () => {
        mix.mediaIn.disconnect(s.input);
        unmeter();
        unstrip();
        s.toMaster.disconnect();
      };
    }
    s.toMonitor.connect(mix.monitor);
    const stop =
      channel.kind === 'desktop'
        ? captureDesktop(mix.ctx, s.input, (p) => useMixerStore.getState().setDesktopProblem(p))
        : captureMic(mix.ctx, deviceId, denoise, s.input, micBack.lost);
    return () => {
      stop();
      unmeter();
      unstrip();
      s.toMaster.disconnect();
      s.toMonitor.disconnect();
    };
  });
  return null;
}
