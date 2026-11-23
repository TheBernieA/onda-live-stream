import { useCallback, useEffect, useState } from 'react';

export interface AudioDevices {
  inputs: MediaDeviceInfo[];
  outputs: MediaDeviceInfo[];
  /** What the system's default input and output are called ('' until access is given). */
  defaultInput: string;
  defaultOutput: string;
  /** Devices have names: microphone access has been given. */
  named: boolean;
}

/** Chrome lists the system default (and on Windows the communications device) as extra entries. */
const isAlias = (d: MediaDeviceInfo): boolean =>
  d.deviceId === 'default' || d.deviceId === 'communications';
const plainName = (label: string): string => label.replace(/^Default - /, '');

async function listDevices(): Promise<AudioDevices> {
  const all = await navigator.mediaDevices.enumerateDevices();
  const of = (kind: MediaDeviceKind) => all.filter((d) => d.kind === kind);
  const ins = of('audioinput');
  const outs = of('audiooutput');
  return {
    inputs: ins.filter((d) => !isAlias(d)),
    outputs: outs.filter((d) => !isAlias(d)),
    defaultInput: plainName(ins.find((d) => d.deviceId === 'default')?.label ?? ''),
    defaultOutput: plainName(outs.find((d) => d.deviceId === 'default')?.label ?? ''),
    named: ins.some((d) => d.label !== ''),
  };
}

/** The computer's microphones and outputs, kept current as devices come and go. */
export function useAudioDevices(): { devices: AudioDevices | null; refresh: () => void } {
  const [devices, setDevices] = useState<AudioDevices | null>(null);
  const refresh = useCallback(() => {
    void listDevices().then(setDevices, () => setDevices(null));
  }, []);
  useEffect(() => {
    refresh();
    navigator.mediaDevices.addEventListener('devicechange', refresh);
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh);
  }, [refresh]);
  return { devices, refresh };
}

/** Ask for the microphone (the system may show its own prompt); true when given. */
export async function requestMicAccess(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const t of stream.getTracks()) t.stop();
    return true;
  } catch {
    return false;
  }
}

/** The input as captured, untouched: the mixer does the processing. */
export function rawInput(deviceId: string): MediaStreamConstraints {
  return {
    audio: {
      ...(deviceId === 'default' ? {} : { deviceId: { exact: deviceId } }),
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  };
}
