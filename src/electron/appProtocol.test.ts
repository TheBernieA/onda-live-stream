import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appFileFor } from './appProtocol';

const root = resolve('/opt/Onda/out/renderer');

describe('appFileFor', () => {
  it('serves files inside the bundle with their type', () => {
    expect(appFileFor(root, 'onda://app/studio/index.html')).toEqual({
      path: join(root, 'studio/index.html'),
      type: 'text/html; charset=utf-8',
    });
    expect(appFileFor(root, 'onda://app/assets/vision.wasm')?.type).toBe('application/wasm');
    expect(appFileFor(root, 'onda://app/assets/pose.task')?.type).toBe('application/octet-stream');
  });

  it('never resolves outside the bundle', () => {
    // The URL parser folds plain ../ back inside; these stay within the bundle (or are refused).
    for (const url of ['onda://app/../../etc/passwd.js', 'onda://app/%2e%2e/%2e%2e/etc/x.js']) {
      const f = appFileFor(root, url);
      if (f) expect(f.path.startsWith(`${root}/`)).toBe(true);
    }
  });

  it('refuses escapes, other hosts and other schemes', () => {
    for (const url of [
      'onda://app/studio/..%2f..%2f..%2fsecrets.json',
      'onda://app/studio/..%5c..%5csecrets.json',
      'onda://app/',
      'onda://other/studio/index.html',
      'file:///opt/Onda/out/renderer/studio/index.html',
      'not a url',
    ])
      expect(appFileFor(root, url)).toBeNull();
  });

  it('refuses file types the studio doesn’t use', () => {
    expect(appFileFor(root, 'onda://app/studio/run.sh')).toBeNull();
    expect(appFileFor(root, 'onda://app/studio/data.txt')).toBeNull();
  });
});
