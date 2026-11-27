import { disableInputSlot } from '../state/deletions';
import { useState } from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { MIC_SLOTS, slotDevice, slotName } from '../audio/mixerModel';
import { Button } from '../components/Button';
import { Dropdown, type DropdownOption } from '../components/Dropdown';
import { Row } from '../components/Field';
import { LevelMeter } from '../components/LevelMeter';
import { Segmented } from '../components/Segmented';
import { requestMicAccess, useAudioDevices, type AudioDevices } from '../lib/devices';
import { playTestTone } from '../lib/testTone';
import { DesktopAudioNote } from '../mixer/ChannelRow';
import { useMixerStore } from '../state/mixer';
import { usePrefsStore } from '../state/prefs';
import { useUiStore } from '../state/ui';
import { Card, PageHeader } from './parts';
import { DeskCard } from './DeskCard';

const DISABLED = 'disabled';

const deviceOptions = (
  list: MediaDeviceInfo[],
  defaultName: string,
  extra: DropdownOption<string>[] = [],
) => [
  { value: 'default', label: 'Default', hint: defaultName || 'The system’s device' },
  ...list.map((d, i) => ({ value: d.deviceId, label: d.label || `Device ${i + 1}` })),
  ...extra,
];

export function AudioSection() {
  const { devices, refresh } = useAudioDevices();
  const notify = useUiStore((s) => s.notify);
  const ask = (): void => {
    void requestMicAccess().then((ok) => {
      if (ok) refresh();
      else
        notify({
          tone: 'error',
          title: 'Microphone access is off',
          body: 'Allow Onda in your system’s privacy settings (Microphone), then try again.',
        });
    });
  };
  return (
    <>
      <PageHeader title="Audio">
        Choose your microphones and where you listen. Levels, buses and processing live in the
        studio’s audio mixer.
      </PageHeader>
      {devices && !devices.named && (
        <div className="mb-4 flex items-center gap-4 rounded-2xl border border-accent/40 bg-accent/10 p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-bg/60">
            <Mic size={18} />
          </span>
          <div className="flex-1 text-[13px]">
            <div className="font-medium">See your microphones by name</div>
            <div className="text-xs text-ink-3">
              Allow microphone access to pick devices and check their levels.
            </div>
          </div>
          <Button variant="primary" onClick={ask}>
            Allow microphone
          </Button>
        </div>
      )}
      <Inputs devices={devices} />
      <MetersCard />
      <Monitoring devices={devices} />
      <DeskCard />
    </>
  );
}

function Inputs({ devices }: { devices: AudioDevices | null }) {
  const channels = useMixerStore((s) => s.channels);
  const setSlot = useMixerStore((s) => s.setSlot);
  const options = deviceOptions(devices?.inputs ?? [], devices?.defaultInput ?? '', [
    { value: DISABLED, label: 'Disabled' },
  ]);
  return (
    <Card title="Inputs">
      <DesktopAudioRow />
      {Array.from({ length: MIC_SLOTS }, (_, slot) => {
        const device = slotDevice(channels, slot);
        const label = slot === 0 ? 'Mic/Aux 1' : slotName(slot);
        return (
          <Row key={slot} label={label} hint={slot === 0 ? 'Your main microphone.' : undefined}>
            {device !== null && devices?.named && <LevelMeter deviceId={device} label={label} />}
            <Dropdown
              label={label}
              value={device ?? DISABLED}
              options={options}
              onChange={(v) => (v === DISABLED ? void disableInputSlot(slot) : setSlot(slot, v))}
            />
          </Row>
        );
      })}
    </Card>
  );
}

function MetersCard() {
  const meters = usePrefsStore((s) => s.meters);
  const setMeters = usePrefsStore((s) => s.setMeters);
  return (
    <Card title="Meters">
      <Row label="Decay rate" hint="How fast meters fall after a peak. Slower is easier to read.">
        <Segmented
          label="Decay rate"
          value={meters.decay}
          options={[
            { value: 'fast', label: 'Fast' },
            { value: 'medium', label: 'Medium' },
            { value: 'slow', label: 'Slow' },
          ]}
          onChange={(decay) => setMeters({ decay })}
        />
      </Row>
      <Row
        label="Peak meter type"
        hint="True peak also catches peaks between samples that can clip once encoded."
      >
        <Segmented
          label="Peak meter type"
          value={meters.peak}
          options={[
            { value: 'sample', label: 'Sample peak' },
            { value: 'true', label: 'True peak' },
          ]}
          onChange={(peak) => setMeters({ peak })}
        />
      </Row>
    </Card>
  );
}

function Monitoring({ devices }: { devices: AudioDevices | null }) {
  const monitor = usePrefsStore((s) => s.monitorDeviceId);
  const setMonitor = usePrefsStore((s) => s.setMonitorDevice);
  const notify = useUiStore((s) => s.notify);
  const [playing, setPlaying] = useState(false);
  const known =
    monitor === 'default' || (devices?.outputs.some((d) => d.deviceId === monitor) ?? true);
  const test = (): void => {
    setPlaying(true);
    playTestTone(known ? monitor : 'default')
      .catch(() =>
        notify({
          tone: 'error',
          title: 'Couldn’t play on that device',
          body: 'Check it’s connected and try again.',
        }),
      )
      .finally(() => setPlaying(false));
  };
  return (
    <Card title="Advanced">
      <Row
        label="Monitoring device"
        hint="Where you hear the mix (bus A): headphones keep it out of your mic."
      >
        <Button size="md" icon={Volume2} onClick={test} disabled={playing}>
          {playing ? 'Playing…' : 'Test'}
        </Button>
        <Dropdown
          label="Monitoring device"
          value={known ? monitor : 'default'}
          options={deviceOptions(devices?.outputs ?? [], devices?.defaultOutput ?? '')}
          onChange={setMonitor}
        />
      </Row>
    </Card>
  );
}

const DESKTOP_OPTIONS: DropdownOption<string>[] = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Disabled' },
];

/**
 * Desktop audio: a mixer channel that's always there; on here means it isn't muted. Shaped like
 * the Mic/Aux rows (a dropdown in the same column) so the card reads as one list.
 */
function DesktopAudioRow() {
  const channel = useMixerStore((s) => s.channels.find((c) => c.kind === 'desktop'));
  const update = useMixerStore((s) => s.update);
  if (!channel) return null;
  const on = !channel.muted;
  return (
    <>
      <Row label="Desktop audio" hint="Everything this computer plays: games, music, calls.">
        <Dropdown
          label="Desktop audio"
          value={on ? 'on' : 'off'}
          options={DESKTOP_OPTIONS}
          onChange={(v) => update(channel.id, { muted: v !== 'on' })}
        />
      </Row>
      {on && <DesktopAudioNote />}
    </>
  );
}
