import { createServer } from 'node:http';
import { CALLBACK_PATH, readCallback, type CallbackResult } from './oauth';

export type LoopbackResult = Exclude<CallbackResult, { kind: 'ignore' }> | { kind: 'cancelled' };

export interface Loopback {
  /** The address the provider sends the browser back to (127.0.0.1, a free port). */
  redirectUri: string;
  /** The sign-in's answer, once: a code, a refusal, an error, a timeout or a cancel. */
  result: Promise<LoopbackResult>;
  cancel: () => void;
}

export type OpenLoopback = (state: string, timeoutMs: number) => Promise<Loopback>;

/**
 * A one-off HTTP server on 127.0.0.1 (never other interfaces) that waits for the browser to
 * come back from the provider's sign-in page, answers it with a short "back to Onda" page, and
 * closes. Requests that aren't the answer (wrong path or state) get a 404 and change nothing.
 */
export const openLoopback: OpenLoopback = async (state, timeoutMs) => {
  let settle: (r: LoopbackResult) => void = () => undefined;
  const result = new Promise<LoopbackResult>((resolve) => (settle = resolve));

  const server = createServer((req, res) => {
    const answer = readCallback(new URL(req.url ?? '/', 'http://127.0.0.1'), state);
    if (answer.kind === 'ignore') {
      res.writeHead(404).end();
      return;
    }
    const ok = answer.kind === 'code';
    res
      .writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      })
      .end(page(ok));
    settle(answer);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  const timer = setTimeout(() => settle({ kind: 'error', reason: 'timeout' }), timeoutMs);
  void result.finally(() => {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  });

  return {
    redirectUri: `http://127.0.0.1:${port}${CALLBACK_PATH}`,
    result,
    cancel: () => settle({ kind: 'cancelled' }),
  };
};

function page(ok: boolean): string {
  const [title, body] = ok
    ? ['You’re signed in', 'Go back to Onda. You can close this tab.']
    : ['Sign-in didn’t finish', 'Go back to Onda to try again. You can close this tab.'];
  return `<!doctype html><html><head><meta charset="utf-8"><title>Onda</title><style>
body{margin:0;height:100vh;display:grid;place-items:center;background:#08090b;color:#ececf1;
font:15px/1.5 -apple-system,'Segoe UI',system-ui,sans-serif}h1{font-size:20px;margin:0 0 6px}
p{margin:0;color:#a1a2ad}main{text-align:center}</style></head><body><main>
<h1>${title}</h1><p>${body}</p></main></body></html>`;
}
