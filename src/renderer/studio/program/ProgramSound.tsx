import { useEffect } from 'react';
import { dbToGain } from '../audio/levels';
import type { Channel } from '../audio/mixerModel';
import { stripParams } from '../audio/stripParams';
import { captureDesktop, captureMic, useChannelStrip } from '../audio/useChannelStrip';
import { streamMix } from '../lib/streamMix';
import { useMixerStore } from '../state/mixer';
import { BackgroundAudio } from '../shell/BackgroundAudio';
import { CoverMusic } from '../cover/CoverMusic';

/**
 * The stream's sound in the stream window: each microphone through its channel strip (trim,
 * delay, gate, EQ, compressor, fader, pan) onto the master bus; videos and music through the
 * Media channel's strip; the master fader and limiter. The background track and cover music play
 * here too, into the mix. Solo and bus A are for your headphones: the stream ignores them.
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

  // No Media channel in the mixer: media goes to the stream as it is.
  const hasMedia = Boolean(media);
  useEffect(() => {
    const mix = streamMix();
    if (!mix || hasMedia) return;
    mix.media.connect(mix.master);
    return () => mix.media.disconnect(mix.master);
  }, [hasMedia]);

  return (
    <>
      {channels
        .filter((c) => c.kind === 'mic')
        .map((c) => (
          <MicStrip key={c.id} channel={c} />
        ))}
      {channels
        .filter((c) => c.kind === 'desktop')
        .map((c) => (
          <DesktopStrip key={c.id} channel={c} />
        ))}
      {media && <MediaStrip channel={media} />}
      <BackgroundAudio />
      <CoverMusic />
    </>
  );
}

function MicStrip({ channel }: { channel: Channel }) {
  const mix = streamMix();
  const { id, deviceId, denoise } = channel;
  useChannelStrip(mix?.ctx ?? null, `${deviceId}|${denoise}`, stripParams(channel, false), (s) => {
    if (!mix) return () => undefined;
    s.toMaster.connect(mix.master);
    const unout = mix.addOut(id, s.toMaster);
    const stop = captureMic(mix.ctx, deviceId, denoise, s.input);
    return () => {
      unout();
      stop();
      s.toMaster.disconnect();
    };
  });
  return null;
}

function DesktopStrip({ channel }: { channel: Channel }) {
  const mix = streamMix();
  useChannelStrip(mix?.ctx ?? null, 'desktop', stripParams(channel, false), (s) => {
    if (!mix) return () => undefined;
    s.toMaster.connect(mix.master);
    const unout = mix.addOut(channel.id, s.toMaster);
    const stop = captureDesktop(mix.ctx, s.input, () => undefined);
    return () => {
      unout();
      stop();
      s.toMaster.disconnect();
    };
  });
  return null;
}

function MediaStrip({ channel }: { channel: Channel }) {
  const mix = streamMix();
  useChannelStrip(mix?.ctx ?? null, 'media', stripParams(channel, false), (s) => {
    if (!mix) return () => undefined;
    mix.media.connect(s.input);
    s.toMaster.connect(mix.master);
    const unout = mix.addOut(channel.id, s.toMaster);
    return () => {
      unout();
      mix.media.disconnect(s.input);
      s.toMaster.disconnect();
    };
  });
  return null;
}
