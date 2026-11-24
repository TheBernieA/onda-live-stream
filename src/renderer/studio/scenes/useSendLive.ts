import { useStudioStore } from '../state/studio';
import { editIsAhead } from './liveView';

/**
 * Sending Preview live, wherever it's offered (the arrow, the Background panel): whether
 * there's anything to send (studio mode, and Preview differs from Live) and the send.
 */
export function useSendLive(): { studioMode: boolean; ahead: boolean; send: () => void } {
  const studioMode = useStudioStore((s) => s.studioMode);
  const ahead = useStudioStore(editIsAhead);
  const send = useStudioStore((s) => s.takeLive);
  return { studioMode, ahead, send };
}
