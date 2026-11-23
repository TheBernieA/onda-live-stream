import { useEffect, useState } from 'react';
import type { EncoderSupport } from '../../../electron/ipcContract';

/** Asked once per run: main encodes test frames with each encoder, which takes a moment. */
let asked: Promise<EncoderSupport | null> | null = null;

/** Which encoders work on this computer; null while main is still checking. */
export function useEncoderSupport(): EncoderSupport | null {
  const [support, setSupport] = useState<EncoderSupport | null>(null);
  useEffect(() => {
    let live = true;
    asked ??= window.onda.detectEncoders().catch(() => null);
    void asked.then((s) => {
      if (live) setSupport(s ?? { ffmpeg: false, video: [], appleAac: false });
    });
    return () => {
      live = false;
    };
  }, []);
  return support;
}
