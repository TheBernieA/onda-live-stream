import { AUDIO_KBPS, type Encoding } from '../../../../engine/types';
import { Badge } from '../../components/Badge';
import { Dropdown } from '../../components/Dropdown';
import { Row } from '../../components/Field';
import { Segmented } from '../../components/Segmented';
import { useEncoderSupport } from '../../lib/useEncoderSupport';
import { usePrefsStore } from '../../state/prefs';
import { Card } from '../parts';

export function AudioTab() {
  const audioKbps = usePrefsStore((s) => s.quality.audioKbps);
  const setQuality = usePrefsStore((s) => s.setQuality);
  const audioEncoder = usePrefsStore((s) => s.encoding.audioEncoder);
  const setEncoding = usePrefsStore((s) => s.setEncoding);
  const support = useEncoderSupport();
  const apple = support?.appleAac ?? false;

  return (
    <Card>
      <Row
        label="Audio encoder"
        hint="Apple’s AAC sounds clearer at stream bitrates (voices, music)."
      >
        <Dropdown
          label="Audio encoder"
          value={audioEncoder}
          onChange={(v: Encoding['audioEncoder']) => setEncoding({ audioEncoder: v })}
          options={[
            {
              value: 'auto',
              label: 'Auto (recommended)',
              hint: support
                ? apple
                  ? 'Apple AAC on this computer'
                  : 'FFmpeg AAC on this computer'
                : 'Checking this computer…',
            },
            {
              value: 'aac_at',
              label: 'Apple AAC',
              hint: apple ? 'AudioToolbox' : 'macOS only',
              disabled: !apple,
              trailing: apple ? <Badge tone="ok">Works</Badge> : undefined,
            },
            { value: 'aac', label: 'FFmpeg AAC', hint: 'Works everywhere' },
          ]}
        />
      </Row>
      <Row
        label="Audio bitrate"
        hint="160 kb/s is clear for voice; 256–320 for music-first streams."
      >
        <Segmented
          label="Audio bitrate"
          size="sm"
          value={audioKbps}
          options={AUDIO_KBPS.map((k) => ({ value: k, label: String(k) }))}
          onChange={(v) => setQuality({ audioKbps: v })}
        />
      </Row>
      <Row label="Sample rate" hint="What every platform expects.">
        <span className="font-mono text-xs text-ink-2">48 kHz</span>
      </Row>
      <Row label="Channels">
        <span className="font-mono text-xs text-ink-2">Stereo</span>
      </Row>
      <Row
        label="Silence warning"
        hint="Onda tells you if you’re live but nothing has been heard for 15 seconds."
      >
        <Badge tone="ok">On</Badge>
      </Row>
    </Card>
  );
}
