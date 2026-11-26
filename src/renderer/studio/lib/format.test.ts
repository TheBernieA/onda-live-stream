import { describe, expect, it } from 'vitest';
import { fileSize, percent, seconds } from './format';

describe('format', () => {
  it('writes percents, seconds and sizes', () => {
    expect(percent(0.424)).toBe('42%');
    expect(seconds(800)).toBe('0.8 s');
    expect(fileSize(1_234_000_000)).toBe('1.2 GB');
    expect(fileSize(340_500_000)).toBe('340.5 MB');
    expect(fileSize(200)).toBe('1 KB');
  });
});
