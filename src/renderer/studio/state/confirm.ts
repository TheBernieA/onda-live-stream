import type { ReactNode } from 'react';
import { create } from 'zustand';

export interface ConfirmOptions {
  title: string;
  /** What happens, and what goes with it. */
  body?: ReactNode;
  /** The confirming button's words, e.g. "Delete scene". */
  action: string;
}

interface ConfirmState {
  pending: (ConfirmOptions & { answer: (yes: boolean) => void }) | null;
}

export const useConfirmStore = create<ConfirmState>()(() => ({ pending: null }));

/**
 * Ask before something is deleted or forgotten; true when the creator confirms. One question at
 * a time: a new one answers the previous "no". Works outside React too (key handlers).
 */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  useConfirmStore.getState().pending?.answer(false);
  return new Promise((resolve) => {
    useConfirmStore.setState({
      pending: {
        ...options,
        answer: (yes) => {
          useConfirmStore.setState({ pending: null });
          resolve(yes);
        },
      },
    });
  });
}

/** Run `action` only once the creator confirms. */
export async function confirmThen(
  options: ConfirmOptions,
  action: () => void | Promise<void>,
): Promise<void> {
  if (await askConfirm(options)) await action();
}

// Development: a hot update would leave a second copy of this store that only part of the page
// uses (the rest, the stream feed and the session status among them, keeps the old one), so
// reload the page instead. The session and the stream window carry on.
if (import.meta.hot) import.meta.hot.accept(() => location.reload());
