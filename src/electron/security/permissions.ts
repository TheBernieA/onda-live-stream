/**
 * Which permissions Onda grants, and to whom. Only Onda's own page, and only what its sources
 * need: microphones and cameras (getUserMedia), choosing the output device for monitoring, and
 * display capture, which main answers with the computer's sound only (desktop audio; never the
 * screen: hardening.ts), the list of installed fonts (the Text panel's font picker: names
 * only, nothing leaves the computer), and putting text on the clipboard (Copy buttons, such as
 * Facebook's sign-in code; writing only: reading the clipboard stays refused). Everything else is
 * refused.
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
  if (
    permission === 'speaker-selection' ||
    permission === 'display-capture' ||
    permission === 'local-fonts' ||
    permission === 'clipboard-sanitized-write'
  )
    return true;
  if (permission === 'media')
    return mediaTypes.length > 0 && mediaTypes.every((t) => t === 'audio' || t === 'video');
  return false;
}
