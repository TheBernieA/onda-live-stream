import { protocol } from 'electron';
import { MEDIA_SCHEME } from '../mediaTypes';
import { fileResponse } from './fileResponse';
import type { MediaLibrary } from './mediaLibrary';

/* The scheme is registered with the app's own in appProtocol.ts (registerSchemes). */

/**
 * `onda-media://item/<id>`: a file in the media library, with byte ranges; nothing else. Onda's
 * own pages may read it cross-origin (CORS), so the stream window's sound mix (WebAudio) can
 * hear videos and music; no other origin can.
 */
export function handleMediaScheme(
  library: MediaLibrary,
  isOurOrigin: (origin: string) => boolean,
): void {
  protocol.handle(MEDIA_SCHEME, async (req) => {
    const url = new URL(req.url);
    const id = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    if (url.hostname !== 'item' || !/^[A-Za-z0-9-]{1,64}$/.test(id)) {
      return new Response('Bad request', { status: 400 });
    }
    const found = await library.resolve(id);
    if (!found) return new Response('Not found', { status: 404 });
    const res = await fileResponse(found.path, found.mime, req.headers.get('range'));
    const origin = req.headers.get('origin');
    if (origin && isOurOrigin(origin)) {
      res.headers.set('Access-Control-Allow-Origin', origin);
      res.headers.set('Vary', 'Origin');
    }
    return res;
  });
}
