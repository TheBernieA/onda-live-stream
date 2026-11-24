import { useCallback, useEffect, useState } from 'react';

/**
 * The computer's capture devices (microphones, cameras) and outputs, listed and kept current as
 * they come and go. Names only appear once access to that kind of device has been given.
 */

export interface AudioDevices {
  inputs: MediaDeviceInfo[];
  outputs: MediaDeviceInfo[];
  /** What the system's default input and output are called ('' until access is given). */
  defaultInput: string;
  defaultOutput: string;
  /** Devices have names: microphone access has been given. */
  named: boolean;
}

export interface Cameras {
  cameras: MediaDeviceInfo[];
  /** Cameras have names: camera access has been given. */
  named: boolean;
}

/** Chrome lists the system default (and on Windows the communications device) as extra entries. */
const isAlias = (d: MediaDeviceInfo): boolean =>
  d.deviceId === 'default' || d.deviceId === 'communications';
const plainName = (label: string): string => label.replace(/^Default - /, '');

async function listAudio(): Promise<AudioDevices> {
  const all = await navigator.mediaDevices.enumerateDevices();
  const ins = all.filter((d) => d.kind === 'audioinput');
  const outs = all.filter((d) => d.kind === 'audiooutput');
  return {
    inputs: ins.filter((d) => !isAlias(d)),
    outputs: outs.filter((d) => !isAlias(d)),
    defaultInput: plainName(ins.find((d) => d.deviceId === 'default')?.label ?? ''),
    defaultOutput: plainName(outs.find((d) => d.deviceId === 'default')?.label ?? ''),
    named: ins.some((d) => d.label !== ''),
  };
}

export async function listCameras(): Promise<Cameras> {
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === 'videoinput' && d.deviceId !== '',
  );
  return { cameras, named: cameras.some((d) => d.label !== '') };
}

/** A device list, read now and again whenever devices change. `read` must be stable. */
function useDeviceList<T>(read: () => Promise<T>): { devices: T | null; refresh: () => void } {
  const [devices, setDevices] = useState<T | null>(null);
  const refresh = useCallback(() => {
    void read().then(setDevices, () => setDevices(null));
  }, [read]);
  useEffect(() => {
    refresh();
    navigator.mediaDevices.addEventListener('devicechange', refresh);
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh);
  }, [refresh]);
  return { devices, refresh };
}

/** The computer's microphones and outputs. */
export const useAudioDevices = () => useDeviceList(listAudio);
/** The computer's cameras (webcams, capture cards, phones that show up as cameras). */
export const useCameras = () => useDeviceList(listCameras);

export type AccessResult = 'granted' | 'denied' | 'none';

/** Ask for a kind of device (the system may show its own prompt). */
async function requestAccess(kind: 'audio' | 'video'): Promise<AccessResult> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ [kind]: true });
    for (const t of stream.getTracks()) t.stop();
    return 'granted';
  } catch (err) {
    return err instanceof DOMException && err.name === 'NotFoundError' ? 'none' : 'denied';
  }
}

export const requestMicAccess = async (): Promise<boolean> =>
  (await requestAccess('audio')) === 'granted';
export const requestCameraAccess = (): Promise<AccessResult> => requestAccess('video');

/**
 * The input as captured, untouched: the mixer does the processing. `denoise` turns on the
 * browser's own noise suppression (the mixer's Noise suppression switch).
 */
export function rawInput(deviceId: string, denoise = false): MediaStreamConstraints {
  return {
    audio: {
      ...(deviceId === 'default' ? {} : { deviceId: { exact: deviceId } }),
      echoCancellation: false,
      noiseSuppression: denoise,
      autoGainControl: false,
    },
  };
}
