import { describe, expect, it } from 'vitest';
import { authorizeUrl, challengeFor, grantedAll, newPkce, readCallback } from './oauth';

describe('PKCE', () => {
  it('matches RFC 7636’s example', () => {
    expect(challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('makes a fresh, URL-safe verifier and state each time', () => {
    const a = newPkce();
    const b = newPkce();
    expect(a.verifier).not.toBe(b.verifier);
    expect(a.state).not.toBe(b.state);
    expect(a.verifier).toMatch(/^[\w-]{43}$/);
    expect(a.challenge).toBe(challengeFor(a.verifier));
  });
});

describe('authorizeUrl', () => {
  it('asks for a code with an S256 challenge', () => {
    const pkce = { verifier: 'v', challenge: 'c', state: 's' };
    const url = new URL(
      authorizeUrl('https://accounts.example/auth', {
        clientId: 'id',
        redirectUri: 'http://127.0.0.1:5000/callback',
        scopes: ['a', 'b'],
        pkce,
        extra: { prompt: 'consent' },
      }),
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'id',
      redirect_uri: 'http://127.0.0.1:5000/callback',
      response_type: 'code',
      scope: 'a b',
      code_challenge: 'c',
      code_challenge_method: 'S256',
      state: 's',
      prompt: 'consent',
    });
  });
});

describe('readCallback', () => {
  const at = (q: string, path = '/callback') => new URL(`http://127.0.0.1:1${path}?${q}`);

  it('takes the code when the state matches', () => {
    expect(readCallback(at('state=s&code=abc'), 's')).toEqual({ kind: 'code', code: 'abc' });
  });
  it('ignores other paths and a wrong state', () => {
    expect(readCallback(at('', '/favicon.ico'), 's').kind).toBe('ignore');
    expect(readCallback(at('state=x&code=abc'), 's').kind).toBe('ignore');
  });
  it('tells a refusal from an error', () => {
    expect(readCallback(at('state=s&error=access_denied'), 's').kind).toBe('denied');
    expect(readCallback(at('state=s&error=server_error'), 's')).toEqual({
      kind: 'error',
      reason: 'server_error',
    });
    expect(readCallback(at('state=s'), 's').kind).toBe('error');
  });
});

describe('grantedAll', () => {
  it('needs every scope asked for', () => {
    expect(grantedAll('a b c', ['a', 'b'])).toBe(true);
    expect(grantedAll('a', ['a', 'b'])).toBe(false);
    expect(grantedAll(undefined, ['a'])).toBe(true);
  });
});
