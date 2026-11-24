import { useEffect, useRef } from 'react';
import { rawInput } from '../lib/devices';
import { ChannelStrip } from './channelStrip';
import type { StripParams } from './stripParams';

/**
 * A channel strip in `ctx` for as long as `key` stays the same: made, given `params` (and every
 * change to them), and wired by `wire` (which returns its unwiring). Nothing while ctx is null.
 */
export function useChannelStrip(
  ctx: AudioContext | null,
  key: string,
  params: StripParams,
  wire: (strip: ChannelStrip) => () => void,
): void {
  const strip = useRef<ChannelStrip | null>(null);
  const latest = useRef({ params, wire });
  useEffect(() => {
    latest.current = { params, wire };
  });

  useEffect(() => {
    if (!ctx) return;
    let alive = true;
    let made: ChannelStrip | null = null;
    let unwire: (() => void) | null = null;
    void ChannelStrip.create(ctx).then((s) => {
      if (!alive) return s.dispose();
      made = s;
      strip.current = s;
      s.apply(latest.current.params);
      unwire = latest.current.wire(s);
    });
    return () => {
      alive = false;
      unwire?.();
      made?.dispose();
      strip.current = null;
    };
  }, [ctx, key]);

  const sig = JSON.stringify(params);
  useEffect(() => {
    strip.current?.apply(latest.current.params);
  }, [sig]);
}

/**
 * A microphone into `into` (captured raw, or with the browser's noise suppression). Returns the
 * stop: it closes the capture, also if it's still opening. No access or no device: silence.
 */
export function captureMic(
  ctx: AudioContext,
  deviceId: string,
  denoise: boolean,
  into: AudioNode,
): () => void {
  let alive = true;
  let stream: MediaStream | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  navigator.mediaDevices.getUserMedia(rawInput(deviceId, denoise)).then(
    (s) => {
      if (!alive) {
        for (const t of s.getTracks()) t.stop();
        return;
      }
      stream = s;
      source = ctx.createMediaStreamSource(s);
      source.connect(into);
      void ctx.resume();
    },
    () => undefined,
  );
  return () => {
    alive = false;
    source?.disconnect();
    for (const t of stream?.getTracks() ?? []) t.stop();
  };
}
