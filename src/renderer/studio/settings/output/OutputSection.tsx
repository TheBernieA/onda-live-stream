import { useState } from 'react';
import { FeatureBadge } from '../../components/Badge';
import { Segmented } from '../../components/Segmented';
import { SoonPanel } from '../../components/SoonPanel';
import { Tabs } from '../../components/Tabs';
import { usePrefsStore } from '../../state/prefs';
import { Card, PageHeader } from '../parts';
import { AudioTab } from './AudioTab';
import { RecordingTab } from './RecordingTab';
import { AutoLightenRow, SimpleOutput } from './SimpleOutput';
import { StreamingTab } from './StreamingTab';

type Tab = 'streaming' | 'audio' | 'recording' | 'replay';

export function OutputSection() {
  const mode = usePrefsStore((s) => s.outputMode);
  const setMode = usePrefsStore((s) => s.setOutputMode);
  const [tab, setTab] = useState<Tab>('streaming');
  return (
    <>
      <div className="flex items-start justify-between gap-6">
        <PageHeader title="Output">
          {mode === 'simple'
            ? 'One choice sets size, frame rate, bitrates and encoder. Whatever you pick, Onda lowers the bitrate by itself when your upload struggles.'
            : 'Every encoder setting, for when you know what you want. Settings an encoder can’t use are hidden for it.'}
        </PageHeader>
        <Segmented
          label="Output mode"
          value={mode}
          options={[
            { value: 'simple', label: 'Simple' },
            { value: 'advanced', label: 'Advanced' },
          ]}
          onChange={setMode}
        />
      </div>
      {mode === 'simple' ? (
        <SimpleOutput />
      ) : (
        <>
          <Tabs
            label="Output settings"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'streaming', label: 'Streaming' },
              { value: 'audio', label: 'Audio' },
              { value: 'recording', label: 'Recording' },
              { value: 'replay', label: 'Replay buffer', trailing: <FeatureBadge id="replay" /> },
            ]}
          />
          {tab === 'streaming' && (
            <>
              <StreamingTab />
              <div className="mt-4">
                <Card>
                  <AutoLightenRow />
                </Card>
              </div>
            </>
          )}
          {tab === 'audio' && <AudioTab />}
          {tab === 'recording' && <RecordingTab />}
          {tab === 'replay' && (
            <div className="rounded-2xl surface">
              <SoonPanel feature="replay" />
            </div>
          )}
        </>
      )}
    </>
  );
}
