import { contextBridge, ipcRenderer } from 'electron';
import type { EncodeConfig, EncoderChannel } from '../../engine/types';
import { Channels } from '../ipcContract';
import type { MediaItem } from '../mediaTypes';
import { receiveGpuFrames } from './gpuFrames';
import { listen } from './listen';

/**
 * The stream window's API. `onda` is the small part of the studio's API that the shared picture
 * components call (the media list, the platform); `ondaProgram` is the window's own: parts in,
 * sound out.
 */
contextBridge.exposeInMainWorld('onda', {
  platform: process.platform,
  media: {
    list: (): Promise<MediaItem[] | null> =>
      ipcRenderer.invoke(Channels.mediaList) as Promise<MediaItem[] | null>,
  },
});

const api = {
  /** A part of what Live shows and plays, from the studio. */
  onPart: (cb: (part: unknown) => void): (() => void) => listen(Channels.programPart, cb),
  /** The page is listening: send every part as it is now. */
  ready: (): void => ipcRenderer.send(Channels.programReady),
  /** A batch of the stream's sound: 48 kHz stereo float32, interleaved. */
  pcm: (chunk: Float32Array): void =>
    ipcRenderer.send(
      Channels.programPcm,
      new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength),
    ),
  /**
   * The GPU pipeline's encoder: the picture arrives as GPU frames, main says when to encode,
   * and the encoded frames and the encoder's reports go back.
   */
  encoder: {
    onFrame: receiveGpuFrames(),
    onEncode: (cb) => listen(Channels.programEncode, cb),
    sendVideo: (data, key, timestampUs, config) =>
      ipcRenderer.send(Channels.programVideo, data, key, timestampUs, config),
    reportEncoder: (r) => ipcRenderer.send(Channels.programEncoder, r),
  } satisfies EncoderChannel,
  /** main asks whether the hardware encoder can do a size (answered with a 'caps' report). */
  onProbe: (cb: (cfg: EncodeConfig) => void): (() => void) => listen(Channels.programProbe, cb),
} as const;

export type ProgramApi = typeof api;

contextBridge.exposeInMainWorld('ondaProgram', api);
