import { protocol } from 'electron';
import { MEDIA_SCHEME } from '../mediaTypes';
import { fileResponse } from './fileResponse';
import type { MediaLibrary } from './mediaLibrary';

/** Must run before `app.ready`: media streams and seeks like any web media. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true },
    },
  ]);
}

/** `onda-media://item/<id>`: a file in the media library, with byte ranges; nothing else. */
export function handleMediaScheme(library: MediaLibrary): void {
  protocol.handle(MEDIA_SCHEME, async (req) => {
    const url = new URL(req.url);
    const id = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    if (url.hostname !== 'item' || !/^[A-Za-z0-9-]{1,64}$/.test(id)) {
      return new Response('Bad request', { status: 400 });
    }
    const found = await library.resolve(id);
    if (!found) return new Response('Not found', { status: 404 });
    return fileResponse(found.path, found.mime, req.headers.get('range'));
  });
}
