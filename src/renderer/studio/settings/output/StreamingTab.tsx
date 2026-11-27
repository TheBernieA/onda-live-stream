import { resetEncoding } from '../../state/deletions';
import { CircleExclamationPoint, Info, RotateCcw } from 'lucide-react';
import { streamSize } from '../../../../engine/performance';
import {
  ENCODER_CAPS,
  ENCODER_NAMES,
  recommendedKbps,
  STREAM_ENCODERS,
  type Encoding,
  type RateControl,
  type StreamEncoderId,
} from '../../../../engine/types';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Dropdown, type DropdownOption } from '../../components/Dropdown';
import { Row } from '../../components/Field';
import { Segmented } from '../../components/Segmented';
import { Slider } from '../../components/Slider';
import { Switch } from '../../components/Switch';
import { cn } from '../../lib/cn';
import { useEncoderSupport } from '../../lib/useEncoderSupport';
import { usePrefsStore } from '../../state/prefs';
import { Card } from '../parts';
import { encodingAdvice } from './encodingAdvice';

/** Encoders that can exist on this kind of computer (detection says which really work). */
const PLATFORM_ENCODERS: Record<string, readonly StreamEncoderId[]> = {
  darwin: ['h264_videotoolbox', 'libx264'],
  win32: ['h264_nvenc', 'h264_qsv', 'h264_amf', 'h264_mf', 'libx264'],
};
const OTHER_ENCODERS: readonly StreamEncoderId[] = ['h264_nvenc', 'h264_qsv', 'libx264'];

const isEncoder = (v: string): v is StreamEncoderId =>
  (STREAM_ENCODERS as readonly string[]).includes(v);

const RATE_LABEL: Record<RateControl, string> = { cbr: 'CBR', vbr: 'VBR', cqp: 'Constant quality' };

function useEncoderOptions(): DropdownOption<string>[] {
  const support = useEncoderSupport();
  const here = PLATFORM_ENCODERS[window.onda.platform] ?? OTHER_ENCODERS;
  return [
    {
      value: 'auto',
      label: 'Auto (recommended)',
      hint: 'Graphics card, straight to the stream · lowest delay',
    },
    ...here.map((id): DropdownOption<string> => {
      const works = support?.video.includes(id) ?? false;
      return {
        value: id,
        label: ENCODER_NAMES[id],
        hint: !support
          ? 'Checking this computer…'
          : works
            ? id === 'libx264'
              ? 'Uses the processor'
              : 'Hardware encoder'
            : 'Not available on this computer',
        disabled: !works,
        trailing: works ? <Badge tone="ok">Works</Badge> : undefined,
      };
    }),
  ];
}

export function StreamingTab() {
  const quality = usePrefsStore((s) => s.quality);
  const setQuality = usePrefsStore((s) => s.setQuality);
  const options = useEncoderOptions();
  const recommended = recommendedKbps(quality.height, quality.fps);
  const encoder = isEncoder(quality.encoder) ? quality.encoder : null;

  return (
    <>
      <Card title="Video">
        <Row
          label="Video encoder"
          hint="Auto hands frames from your graphics card straight to the stream."
        >
          <Dropdown
            label="Video encoder"
            value={quality.encoder}
            options={options}
            onChange={(e) => setQuality({ encoder: e })}
          />
        </Row>
        <Row
          label="Output resolution"
          hint="What viewers receive. The studio scales your scene to it."
        >
          <Segmented
            label="Output resolution"
            value={quality.height}
            options={([540, 720, 1080] as const).map((h) => ({
              value: h,
              label: `${streamSize(h).width}×${h}`,
            }))}
            onChange={(height) => setQuality({ height })}
          />
        </Row>
        <Row label="Frame rate" hint="60 fps for games and fast motion; it needs more bitrate.">
          <Segmented
            label="Frame rate"
            value={quality.fps}
            options={[
              { value: 30, label: '30 fps' },
              { value: 60, label: '60 fps' },
            ]}
            onChange={(fps) => setQuality({ fps })}
          />
        </Row>
        <div className="py-4">
          <Slider
            label="Video bitrate"
            value={quality.videoKbps}
            min={800}
            max={20000}
            step={100}
            format={(v) => `${v.toLocaleString()} kb/s`}
            onChange={(videoKbps) => setQuality({ videoKbps })}
          />
          <div className="mt-2 flex h-7 items-center justify-between text-xs text-ink-3">
            Recommended for {quality.height}p{quality.fps}: {recommended.toLocaleString()} kb/s.
            When your upload struggles, Onda lowers it by itself.
            {quality.videoKbps !== recommended && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setQuality({ videoKbps: recommended })}
              >
                Use recommended
              </Button>
            )}
          </div>
        </div>
      </Card>
      {encoder ? <EncoderSettings encoder={encoder} /> : <AutoEncoderNote />}
    </>
  );
}

function AutoEncoderNote() {
  return (
    <Card title="Encoder settings">
      <div className="flex gap-3 py-4 text-[12.5px] leading-relaxed text-ink-3">
        <Info size={16} className="mt-0.5 shrink-0 text-accent" />
        Auto tunes its encoder for the lowest delay: constant bitrate, a keyframe every 2 seconds,
        High profile, no B-frames. Choose an encoder above to set rate control, keyframes, presets,
        profile, B-frames and look-ahead yourself.
      </div>
    </Card>
  );
}

function EncoderSettings({ encoder }: { encoder: StreamEncoderId }) {
  const e = usePrefsStore((s) => s.encoding);
  const set = usePrefsStore((s) => s.setEncoding);
  const caps = ENCODER_CAPS[encoder];
  const advice = encodingAdvice(e, encoder);
  const rc = caps.rateControls.includes(e.rateControl) ? e.rateControl : 'cbr';

  return (
    <Card
      title={`Encoder settings · ${ENCODER_NAMES[encoder]}`}
      aside={
        <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => void resetEncoding()}>
          Defaults
        </Button>
      }
    >
      <Row label="Rate control" hint="CBR keeps a steady bitrate: what platforms ask for.">
        <Segmented
          label="Rate control"
          value={rc}
          options={caps.rateControls.map((r) => ({ value: r, label: RATE_LABEL[r] }))}
          onChange={(rateControl) => set({ rateControl })}
        />
      </Row>
      {rc === 'cqp' && (
        <div className="py-4">
          <Slider
            label="Quality level (lower is better and bigger)"
            value={e.cqLevel}
            min={14}
            max={36}
            onChange={(cqLevel) => set({ cqLevel })}
          />
        </div>
      )}
      <div className="py-4">
        <Slider
          label="Keyframe interval"
          value={e.keyframeSec}
          min={1}
          max={10}
          format={(v) => `${v} s`}
          onChange={(keyframeSec) => set({ keyframeSec })}
        />
      </div>
      {caps.preset && (
        <Row
          label="Preset"
          hint="More effort: a better picture at the same bitrate, more work for the computer."
        >
          <Segmented
            label="Preset"
            value={e.preset}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'speed', label: 'Speed' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'quality', label: 'Quality' },
            ]}
            onChange={(preset: Encoding['preset']) => set({ preset })}
          />
        </Row>
      )}
      <Row label="Profile" hint="High is sharpest; every platform and modern player takes it.">
        <Segmented
          label="Profile"
          value={e.profile}
          options={[
            { value: 'baseline', label: 'Baseline' },
            { value: 'main', label: 'Main' },
            { value: 'high', label: 'High' },
          ]}
          onChange={(profile: Encoding['profile']) => set({ profile })}
        />
      </Row>
      {caps.bFrames && (
        <Row label="B-frames" hint="Each one adds a frame of delay.">
          <Segmented
            label="B-frames"
            value={e.profile === 'baseline' ? 0 : e.bFrames}
            options={[0, 1, 2].map((n) => ({ value: n, label: String(n) }))}
            onChange={(bFrames) => set({ bFrames })}
          />
        </Row>
      )}
      {caps.lookahead && (
        <Row
          label="Look-ahead"
          hint="Plans bits over the next frames. Better quality, a little more delay."
        >
          <Switch
            checked={e.lookahead}
            label="Look-ahead"
            onChange={(lookahead) => set({ lookahead })}
          />
        </Row>
      )}
      {caps.psychoVisual && (
        <Row
          label="Psycho-visual tuning"
          hint="Spends bits where the eye looks (spatial adaptive quantisation)."
        >
          <Switch
            checked={e.psychoVisual}
            label="Psycho-visual tuning"
            onChange={(psychoVisual) => set({ psychoVisual })}
          />
        </Row>
      )}
      {advice.length > 0 && (
        <ul className="flex flex-col gap-2 py-4">
          {advice.map((a) => (
            <li
              key={a.text}
              className={cn(
                'flex gap-2.5 text-[12.5px] leading-relaxed',
                a.tone === 'warn' ? 'text-warn' : 'text-ink-3',
              )}
            >
              {a.tone === 'warn' ? (
                <CircleExclamationPoint size={15} className="mt-0.5 shrink-0" />
              ) : (
                <Info size={15} className="mt-0.5 shrink-0" />
              )}
              {a.text}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
