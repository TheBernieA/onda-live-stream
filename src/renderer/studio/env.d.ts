/// <reference types="vite/client" />
import type { OndaApi } from '../../electron/preload/studio';

declare global {
  interface Window {
    onda: OndaApi;
  }
  const __APP_VERSION__: string;
}
