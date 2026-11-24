/// <reference types="vite/client" />
import type { ProgramApi } from '../../electron/preload/program';
import type { OndaApi } from '../../electron/preload/studio';

declare global {
  interface Window {
    onda: OndaApi;
    /** Only in the stream window (src/renderer/program). */
    ondaProgram: ProgramApi;
  }
  const __APP_VERSION__: string;
}
