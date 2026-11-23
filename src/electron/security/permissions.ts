/**
 * Which permissions Onda grants, and to whom. Only Onda's own page, and for now only sound:
 * the microphone (no camera, no screen) and choosing the output device for monitoring. Camera
 * and screen capture are added here when sources arrive. Everything else is refused.
 */
export interface PermissionAsk {
  permission: string;
  /** The asking page is Onda's own (see trust.ts). */
  trusted: boolean;
  /** For 'media': what is being asked for (a request lists them; a check names one). */
  mediaTypes: readonly string[];
}

export function grantPermission({ permission, trusted, mediaTypes }: PermissionAsk): boolean {
  if (!trusted) return false;
  if (permission === 'speaker-selection') return true;
  if (permission === 'media')
    return mediaTypes.length > 0 && mediaTypes.every((t) => t === 'audio');
  return false;
}
