import { useEffect, useRef } from 'react';
import { useConfirmStore } from '../state/confirm';
import { Button } from './Button';
import { Modal } from './Modal';

/** The one confirmation popup (state/confirm.ts › askConfirm). Enter confirms, Escape cancels. */
export function ConfirmDialog() {
  const pending = useConfirmStore((s) => s.pending);
  const confirmButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Focus the action so Enter confirms (the dialog starts on itself: it has no fields).
    if (pending) confirmButton.current?.focus();
  }, [pending]);
  if (!pending) return null;
  return (
    <Modal
      title={pending.title}
      onClose={() => pending.answer(false)}
      width="w-[420px]"
      footer={
        <>
          <span className="flex-1" />
          <Button variant="ghost" onClick={() => pending.answer(false)}>
            Cancel
          </Button>
          <Button ref={confirmButton} variant="live" onClick={() => pending.answer(true)}>
            {pending.action}
          </Button>
        </>
      }
    >
      {pending.body && <div className="text-[13px] leading-relaxed text-ink-2">{pending.body}</div>}
    </Modal>
  );
}
