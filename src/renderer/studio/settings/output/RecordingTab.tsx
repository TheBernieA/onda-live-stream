import { Badge } from '../../components/Badge';
import { Row } from '../../components/Field';
import { Switch } from '../../components/Switch';
import { usePrefsStore } from '../../state/prefs';
import { Card } from '../parts';

export function RecordingTab() {
  const record = usePrefsStore((s) => s.recordWhileStreaming);
  const setRecord = usePrefsStore((s) => s.setRecordWhileStreaming);
  const folder = window.onda.platform === 'darwin' ? 'Movies' : 'Videos';
  return (
    <Card>
      <Row
        label="Record while streaming"
        hint="Keep a copy on this computer every time you go live."
      >
        <Switch checked={record} label="Record while streaming" onChange={setRecord} />
      </Row>
      <Row
        label="Format"
        hint="MP4 plays everywhere. If a stream restarts, the recording continues as a new part."
      >
        <span className="font-mono text-xs text-ink-2">MP4</span>
        <Badge>MKV soon</Badge>
      </Row>
      <Row
        label="Quality"
        hint="The recording is the stream’s own encode: no extra work for the computer."
      >
        <span className="text-xs text-ink-2">Same as stream</span>
        <Badge>Separate encode soon</Badge>
      </Row>
      <Row label="Folder">
        <span className="text-xs text-ink-2">{folder}</span>
        <Badge>Change soon</Badge>
      </Row>
    </Card>
  );
}
