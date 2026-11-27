import { useState } from 'react';
import { RefreshCw, Trash2, Upload } from 'lucide-react';
import { deskProfiles } from '../../../engine/audio/desk';
import { Button, IconButton } from '../components/Button';
import { Dropdown } from '../components/Dropdown';
import { Row, TextInput } from '../components/Field';
import { Switch } from '../components/Switch';
import { deskStatus } from '../lib/desk';
import { removeDeskProfile } from '../state/deletions';
import { deskProfileOf, useDeskStore } from '../state/desk';
import { useUiStore } from '../state/ui';
import { Card } from './parts';

/**
 * Settings › Audio › Sound desk: a digital desk on the network (OSC). Which desk (its profile),
 * where it is, and whether it answers. Desks Onda doesn't know yet come in as profile files.
 */
export function DeskCard() {
  const enabled = useDeskStore((s) => s.enabled);
  const profileId = useDeskStore((s) => s.profile);
  const host = useDeskStore((s) => s.host);
  const port = useDeskStore((s) => s.port);
  const customs = useDeskStore((s) => s.custom);
  const setDesk = useDeskStore((s) => s.set);
  const desk = { enabled, profile: profileId, host, port, custom: customs, set: setDesk };
  const notify = useUiStore((s) => s.notify);
  const [status, setStatus] = useState<string | null>(null);
  const profiles = deskProfiles(desk.custom);
  const profile = deskProfileOf(desk);
  const custom = desk.custom.find((p) => p.id === desk.profile);
  const set = (patch: Partial<typeof desk>): void => {
    setStatus(null);
    desk.set(patch);
  };
  const check = (): void => {
    setStatus('Checking…');
    void deskStatus().then((s) =>
      setStatus(
        s?.answering
          ? `${profile?.name ?? 'The desk'} at ${desk.host} is answering.`
          : `Nothing answers at ${desk.host}. Check the address, the network and the desk type.`,
      ),
    );
  };
  const importProfile = async (): Promise<void> => {
    const r = await window.onda.desk.importProfile();
    if (!r?.file) return;
    if (!r.profile) {
      notify({
        tone: 'error',
        title: 'That isn’t a desk profile',
        body: `${r.file} can’t be used as one.`,
      });
      return;
    }
    const p = r.profile;
    desk.set({
      custom: [...desk.custom.filter((x) => x.id !== p.id), p].slice(-20),
      profile: p.id,
    });
    notify({ tone: 'info', title: `Desk profile “${p.name}” added` });
  };

  return (
    <Card title="Sound desk">
      <Row
        label="Link a sound desk"
        hint="Read a digital desk’s channel EQ and dynamics, and send presets to it, over the network (OSC). Its sound still comes in as an input."
      >
        <Switch
          label="Link a sound desk"
          checked={desk.enabled}
          onChange={(enabled) => set({ enabled })}
        />
      </Row>
      {desk.enabled && (
        <>
          <Row label="Desk" hint={profile?.note ?? 'Which desk it is.'}>
            <Dropdown<string>
              label="Desk"
              value={desk.profile}
              options={profiles.map((p) => ({ value: p.id, label: p.name }))}
              onChange={(id) => set({ profile: id })}
              className="w-[280px]"
            />
            {custom && (
              <IconButton
                icon={Trash2}
                size="sm"
                tone="danger"
                label={`Remove the profile ${custom.name}`}
                onClick={() => void removeDeskProfile(custom.id)}
              />
            )}
          </Row>
          <Row
            label="Address"
            hint="The desk’s network address, and its port if it isn’t the usual one. The desk and this computer must be on the same network."
          >
            <TextInput
              aria-label="Desk address"
              placeholder="192.168.1.50"
              // Remounts when the saved address changes elsewhere, so it always shows what's saved.
              key={`host-${desk.host}`}
              defaultValue={desk.host}
              maxLength={253}
              onBlur={(e) => {
                const host = e.currentTarget.value.trim();
                if (/^[A-Za-z0-9.:\-[\]]*$/.test(host)) set({ host });
                // Not an address: back to the one that's saved, rather than showing one that isn't.
                else e.currentTarget.value = desk.host;
              }}
              className="w-[170px]"
            />
            <TextInput
              aria-label="Desk port"
              placeholder={String(profile?.port ?? '')}
              key={`port-${desk.port}`}
              defaultValue={desk.port ? String(desk.port) : ''}
              maxLength={5}
              onBlur={(e) => {
                const v = e.currentTarget.value.trim();
                const n = Number(v);
                const port =
                  v === '' ? 0 : Number.isInteger(n) && n > 0 && n < 65_536 ? n : desk.port;
                set({ port });
                e.currentTarget.value = port ? String(port) : '';
              }}
              className="w-[80px]"
            />
          </Row>
          <Row label="Check" hint={status ?? 'See if the desk answers.'}>
            <Button variant="secondary" icon={RefreshCw} disabled={!desk.host} onClick={check}>
              Check
            </Button>
          </Row>
          <Row
            label="Import a desk profile"
            hint="For a desk Onda doesn’t know yet: a profile file says where it keeps each channel’s EQ and dynamics."
          >
            <Button variant="ghost" icon={Upload} onClick={() => void importProfile()}>
              Import…
            </Button>
          </Row>
        </>
      )}
    </Card>
  );
}
