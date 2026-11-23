import { contextBridge } from 'electron';

/**
 * The studio window's API. Verbs only, never `ipcRenderer` (CLAUDE.md › Working rules). It grows
 * with the session (go live, record, status) and platform sign-in.
 */
const api = {
  /** The page lays out its title bar around the Mac's traffic lights or Windows' overlay buttons. */
  platform: process.platform,
} as const;

export type OndaApi = typeof api;

contextBridge.exposeInMainWorld('onda', api);
