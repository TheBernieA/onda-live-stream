/**
 * Which permissions Onda grants, and to whom. Only Onda's own page, and only what its sources
 * need: microphones and cameras (getUserMedia) and choosing the output device for monitoring.
 * Screen capture is added here when its source arrives. Everything else is refused.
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
    return mediaTypes.length > 0 && mediaTypes.every((t) => t === 'audio' || t === 'video');
  return false;
}
