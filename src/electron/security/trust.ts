/**
 * Only Onda's own page may call main: the Vite dev server in development, the packaged bundle
 * (a file: URL inside the app) otherwise. Embedded web content never qualifies.
 */
export function isTrustedPageUrl(
  url: string | undefined,
  devUrl: string | undefined,
  bundleUrl: string,
): boolean {
  if (!url) return false;
  if (devUrl) return url.startsWith(`${devUrl}/`);
  return url.startsWith(bundleUrl);
}
