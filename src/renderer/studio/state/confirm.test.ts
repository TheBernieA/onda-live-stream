import { describe, expect, it } from 'vitest';
import { askConfirm, confirmThen, useConfirmStore } from './confirm';

const answer = (yes: boolean) => useConfirmStore.getState().pending?.answer(yes);

describe('askConfirm', () => {
  it('resolves with the answer and closes', async () => {
    const asked = askConfirm({ title: 'Delete?', action: 'Delete' });
    expect(useConfirmStore.getState().pending?.title).toBe('Delete?');
    answer(true);
    expect(await asked).toBe(true);
    expect(useConfirmStore.getState().pending).toBeNull();
  });

  it('a new question answers the open one "no"', async () => {
    const first = askConfirm({ title: 'A', action: 'Go' });
    const second = askConfirm({ title: 'B', action: 'Go' });
    expect(await first).toBe(false);
    expect(useConfirmStore.getState().pending?.title).toBe('B');
    answer(false);
    expect(await second).toBe(false);
  });

  it('confirmThen acts only on yes', async () => {
    let done = 0;
    const no = confirmThen({ title: 'X', action: 'Go' }, () => {
      done++;
    });
    answer(false);
    await no;
    const yes = confirmThen({ title: 'X', action: 'Go' }, () => {
      done++;
    });
    answer(true);
    await yes;
    expect(done).toBe(1);
  });
});
