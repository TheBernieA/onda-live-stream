import type { DesktopAudioProblem } from './mixerModel';
import { useCallback, useEffect, useRef, useState } from 'react';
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

/** Waits before capturing again after a capture was lost (then every 5 minutes). */
const RETRY_MS = [2000, 5000, 10_000, 30_000, 60_000, 120_000, 300_000];
/** A capture that lasted this long was working: the next loss starts the waits over. */
const WORKED_MS = 60_000;

/**
 * Captures that come back by themselves: `attempt` goes into the strip's key, and `lost()`
 * (a refused capture, an ended track: a USB mic pulled, a Bluetooth one dropping) bumps it after
 * a short wait, sooner when an audio device appears. Without it a mic that dropped for a moment
 * stayed silent on the stream until the creator picked another device.
 */
export function useRecapture(): { attempt: number; lost: () => void } {
  const [attempt, setAttempt] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tries = useRef(0);
  const since = useRef(0);
  const again = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    since.current = Date.now();
    setAttempt((n) => n + 1);
  }, []);
  const lost = useCallback(() => {
    if (timer.current) return;
    // A mic that worked for a while and blipped is retried quickly again, not after the longest
    // wait a refused capture (desktop audio without permission) has grown to.
    if (since.current && Date.now() - since.current > WORKED_MS) tries.current = 0;
    const wait = RETRY_MS[Math.min(tries.current, RETRY_MS.length - 1)] ?? 30_000;
    tries.current += 1;
    timer.current = setTimeout(again, wait);
  }, [again]);
  useEffect(() => {
    // A device plugged in (or back): try at once if waiting.
    const plugged = (): void => {
      if (timer.current) again();
    };
    navigator.mediaDevices.addEventListener('devicechange', plugged);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', plugged);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [again]);
  return { attempt, lost };
}

/**
 * A microphone into `into` (captured raw, or with the browser's noise suppression). Returns the
 * stop: it closes the capture, also if it's still opening. No access or no device: silence, and
 * `onLost` (also when the track ends later).
 */
export function captureMic(
  ctx: AudioContext,
  deviceId: string,
  denoise: boolean,
  into: AudioNode,
  onLost: () => void = () => undefined,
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
      for (const t of s.getAudioTracks())
        t.addEventListener('ended', () => {
          if (alive) onLost();
        });
      source = ctx.createMediaStreamSource(s);
      source.connect(into);
      void ctx.resume();
    },
    () => {
      if (alive) onLost();
    },
  );
  return () => {
    alive = false;
    source?.disconnect();
    for (const t of stream?.getTracks() ?? []) t.stop();
  };
}

/** Why desktop audio is silent: no permission (macOS: System Audio Recording), or no support. */

/**
 * The computer's sound (system loopback), minus Onda's own, into `into`. Main answers with
 * sound and the asking page as the picture (dropped here), never the screen. Without macOS's System Audio Recording permission the track arrives already ended,
 * with no error: that's reported as 'permission'. Returns the stop.
 */
export function captureDesktop(
  ctx: AudioContext,
  into: AudioNode,
  onProblem: (p: DesktopAudioProblem | null) => void,
): () => void {
  let alive = true;
  let stream: MediaStream | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  navigator.mediaDevices
    .getDisplayMedia({
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        // Not Onda's own sound (media on the monitoring device, Listen, the test chime): the
        // stream already has it, so it would be heard twice. Measured: this leaves out every
        // Onda window's sound and keeps other apps'.
        restrictOwnAudio: true,
      } as MediaTrackConstraints,
    })
    .then(
      (s) => {
        for (const t of s.getVideoTracks()) t.stop();
        if (!alive) {
          for (const t of s.getTracks()) t.stop();
          return;
        }
        stream = s;
        const track = s.getAudioTracks()[0];
        if (!track || track.readyState === 'ended') return onProblem('permission');
        track.addEventListener('ended', () => alive && onProblem('permission'));
        onProblem(null);
        source = ctx.createMediaStreamSource(new MediaStream([track]));
        source.connect(into);
        void ctx.resume();
      },
      (err: unknown) => {
        if (alive)
          onProblem(
            err instanceof DOMException && err.name === 'NotAllowedError'
              ? 'permission'
              : 'unsupported',
          );
      },
    );
  return () => {
    alive = false;
    source?.disconnect();
    for (const t of stream?.getTracks() ?? []) t.stop();
  };
}
