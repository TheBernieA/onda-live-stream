import { describe, expect, it } from 'vitest';
import type { StreamStatus } from '../contract';
import { recoveryNotices } from './recoveryNotices';

const s = (o: Partial<StreamStatus>): StreamStatus =>
  ({ state: 'live', advice: null, height: 1080, frameRate: 30, ...o }) as StreamStatus;
const titles = (b: StreamStatus | null, a: StreamStatus) =>
  recoveryNotices(b, a).map((n) => n.title);

describe('without studio mode', () => {
  it('doesn’t talk about an Edit preview there isn’t', () => {
    const [n] = recoveryNotices(s({}), s({ advice: 'computer', canLighten: true }), false);
    expect(n?.body).toMatch(/camera effects/);
    const [back] = recoveryNotices(s({ easeOff: true }), s({ easeOff: false }), false);
    expect(back?.body).toBe('The studio is back to full speed.');
  });
});

describe('notices while coping with a computer that can’t keep up', () => {
  it('warns once, offering Lighten when there is a lighter mode', () => {
    const [n] = recoveryNotices(s({}), s({ advice: 'computer', canLighten: true }));
    expect(n?.action?.does).toBe('lighten');
    expect(recoveryNotices(s({ advice: 'computer' }), s({ advice: 'computer' }))).toEqual([]);
    expect(recoveryNotices(s({}), s({ advice: 'computer', canLighten: false }))[0]?.action).toBe(
      undefined,
    );
  });

  it('says when it keeps up again, and whether the preview is back', () => {
    expect(
      titles(s({ advice: 'computer', easeOff: true }), s({ advice: null, easeOff: false })),
    ).toEqual(['Keeping up again']);
    expect(titles(s({ advice: 'computer', easeOff: true }), s({ easeOff: true }))).toEqual([
      'This computer is keeping up again',
    ]);
    // A restart clears the warning too, through 'starting': not "keeping up".
    expect(titles(s({ advice: 'computer' }), s({ state: 'starting' }))).toEqual([]);
    expect(titles(s({ state: 'starting', advice: 'computer' }), s({}))).toEqual([]);
    // Eased off through a lighten restart (warning already gone): the preview's return is told.
    expect(titles(s({ easeOff: true }), s({ easeOff: false }))).toEqual(['Keeping up again']);
  });

  it('struggling on after a lighter mode says so, rather than repeating the first warning', () => {
    expect(
      titles(
        s({ easeOff: true, height: 720, lightened: 'user' }),
        s({ easeOff: true, height: 720, lightened: 'user', advice: 'computer' }),
      ),
    ).toEqual(['Still can’t keep up at this mode']);
    // Eased off for good but never lightened: a new warning, not "still".
    expect(titles(s({ easeOff: true }), s({ easeOff: true, advice: 'computer' }))).toEqual([
      'This computer can’t keep up with the stream',
    ]);
  });

  it('a size change that isn’t Onda’s doing (new settings, a restart) says nothing', () => {
    expect(titles(s({ height: 1080 }), s({ height: 720 }))).toEqual([]);
    expect(titles(s({ height: 720 }), s({ height: 1080 }))).toEqual([]);
  });

  it('names a step down, a step back up, and the offer to go back', () => {
    expect(titles(s({}), s({ height: 720, lightened: 'auto' }))).toEqual([
      'Stream lightened to 720p 30 fps',
    ]);
    expect(
      titles(s({ height: 1080, frameRate: 60 }), s({ frameRate: 30, lightened: 'user' })),
    ).toEqual(['Stream lightened to 1080p 30 fps']);
    expect(titles(s({ height: 720, lightened: 'auto' }), s({ lightened: null }))).toEqual([
      'Stream back up to 1080p 30 fps',
    ]);
    const [offer] = recoveryNotices(
      s({ height: 720 }),
      s({ height: 720, canRestore: true, restoreTo: { height: 1080, fps: 30 } }),
    );
    expect(offer?.action).toEqual({ label: 'Back to 1080p 30 fps', does: 'restore' });
  });
});

describe('a stream with no sound', () => {
  it('warns once when it goes silent, and says when the sound is back', () => {
    expect(titles(s({ silent: false }), s({ silent: true }))).toEqual(['Your stream has no sound']);
    expect(titles(s({ silent: true }), s({ silent: true }))).toEqual([]);
    expect(titles(s({ silent: true }), s({ silent: false }))).toEqual([
      'Your stream has sound again',
    ]);
    expect(titles(null, s({ state: 'starting', silent: true }))).toEqual([]);
  });
});
