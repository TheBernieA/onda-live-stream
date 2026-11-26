import { contextBridge, ipcRenderer } from 'electron';
import { Channels } from '../ipcContract';
import type { MediaItem } from '../mediaTypes';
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
} as const;

export type ProgramApi = typeof api;

contextBridge.exposeInMainWorld('ondaProgram', api);
