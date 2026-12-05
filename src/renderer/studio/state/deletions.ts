import { itemLabel } from '../scenes/itemInfo';
import { PLATFORMS } from '../platforms/platforms';
import { useAccountsStore } from './accounts';
import { coverUses } from '../cover/cover';
import { confirmThen } from './confirm';
import { useCoverStore } from './cover';
import { useMediaStore } from './media';
import { useStreamKeysStore } from './streamKeys';
import { useStudioStore } from './studio';
import { useUiStore } from './ui';
import { DEFAULT_DESK_PROFILE, useDeskStore } from './desk';
import { usePresetsStore } from './presets';
import { useTextStylesStore } from './textStyles';
import { useMixerStore } from './mixer';
import { useLayoutStore } from './layout';
import { usePrefsStore } from './prefs';
import { slotChannelId, startingProcessing } from '../audio/mixerModel';
import type { AccountPlatform } from '../contract';

/**
 * Everything that deletes or forgets, each asking first. Every button, menu and shortcut that
 * removes something calls one of these, so the question (and what it says goes with it) is the
 * same wherever it's asked.
 */

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Remove an item (camera, media, text) from a scene. */
export function removeSceneItem(sceneId: string, itemId: string): Promise<void> {
  const s = useStudioStore.getState();
  const item = s.items[sceneId]?.find((i) => i.id === itemId);
  if (!item) return Promise.resolve();
  const scene = s.scenes.find((x) => x.id === sceneId)?.name ?? 'this scene';
  const onLive = s.live?.sceneId === sceneId && s.live.items.some((i) => i.id === itemId);
  return confirmThen(
    {
      title: `Remove “${itemLabel(item)}”?`,
      body: `It leaves ${scene}${onLive ? ', and Live too' : ''}.${item.type === 'media' ? ' The file stays in Media.' : ''}`,
      action: 'Remove',
    },
    () => {
      useStudioStore.getState().removeItem(sceneId, itemId);
      const sel = useUiStore.getState().selected;
      if (sel?.itemId === itemId) useUiStore.getState().select(null);
    },
  );
}

export function deleteScene(sceneId: string): Promise<void> {
  const s = useStudioStore.getState();
  const scene = s.scenes.find((x) => x.id === sceneId);
  if (!scene || s.scenes.length < 2) return Promise.resolve();
  const n = s.items[sceneId]?.length ?? 0;
  const live = s.activeSceneId === sceneId;
  return confirmThen(
    {
      title: `Delete the scene “${scene.name}”?`,
      body: [
        n ? `Its ${plural(n, 'source')} and background go with it.` : 'It has nothing in it yet.',
        live ? 'It’s live now: the next scene takes over.' : '',
      ]
        .filter(Boolean)
        .join(' '),
      action: 'Delete scene',
    },
    () => useStudioStore.getState().removeScene(sceneId),
  );
}

/** Take a file out of the media library (and every scene showing it). */
export function removeMediaFile(mediaId: string): Promise<void> {
  const name = useMediaStore.getState().items.find((m) => m.id === mediaId)?.name ?? 'this file';
  const s = useStudioStore.getState();
  const scenes = new Set([
    ...Object.entries(s.items)
      .filter(([, list]) => list.some((i) => i.type === 'media' && i.mediaId === mediaId))
      .map(([id]) => id),
    ...Object.entries(s.backgrounds)
      .filter(([, bg]) => bg.kind === 'media' && bg.mediaId === mediaId)
      .map(([id]) => id),
  ]);
  return confirmThen(
    {
      title: `Remove “${name}” from Media?`,
      body: [
        scenes.size ? `It also leaves ${plural(scenes.size, 'scene')} that show it.` : '',
        coverUses(useCoverStore.getState(), mediaId) ? 'The cover stops using it.' : '',
        'The file itself stays on your computer.',
      ]
        .filter(Boolean)
        .join(' '),
      action: 'Remove',
    },
    () => useMediaStore.getState().remove(mediaId),
  );
}

export function removeDestination(id: string): Promise<void> {
  const d = useStudioStore.getState().destinations.find((x) => x.id === id);
  if (!d) return Promise.resolve();
  return confirmThen(
    {
      title: `Remove ${d.name}?`,
      body: `Onda stops streaming to it${PLATFORMS[d.platform].server === 'address' ? '' : ' and forgets its stream key'}.`,
      action: 'Remove destination',
    },
    async () => {
      await useStreamKeysStore.getState().forget(id);
      useStudioStore.getState().removeDestination(id);
    },
  );
}

export function forgetStreamKey(id: string): Promise<void> {
  const name = useStudioStore.getState().destinations.find((x) => x.id === id)?.name;
  return confirmThen(
    {
      title: `Forget ${name ? `${name}’s` : 'this'} stream key?`,
      body: 'It’s deleted from your keychain. You’ll paste it again before going live there.',
      action: 'Forget key',
    },
    () => useStreamKeysStore.getState().forget(id),
  );
}

export function disconnectAccount(
  platform: AccountPlatform,
  channel: { id: string; name: string },
): Promise<void> {
  const name = PLATFORMS[platform].name;
  return confirmThen(
    {
      title: `Disconnect ${channel.name}?`,
      body:
        platform === 'facebook'
          ? 'Onda gives back its access to this Facebook account, and its Pages leave the destinations’ list (a destination set to one of them needs a Page or a key again). Your Pages and videos aren’t affected, and you can connect again any time.'
          : `Onda stops reading this ${name} channel’s chat and gives back its access. Saved stream keys stay; the channel and its videos aren’t affected, and you can connect it again any time.`,
      action: 'Disconnect',
    },
    () => useAccountsStore.getState().disconnect(platform, channel.id),
  );
}

/** Delete one of the creator's processing presets. */
export function deletePreset(id: string): Promise<void> {
  const s = usePresetsStore.getState();
  const preset = s.presets.find((p) => p.id === id);
  if (!preset) return Promise.resolve();
  return confirmThen(
    {
      title: `Delete the preset “${preset.name}”?`,
      body: 'Channels it was applied to keep their sound; only the saved preset goes.',
      action: 'Delete preset',
    },
    () => s.setPresets(usePresetsStore.getState().presets.filter((p) => p.id !== id)),
  );
}

/** Delete a saved text style (text already on the picture keeps its look). */
export function deleteTextStyle(id: string): Promise<void> {
  const style = useTextStylesStore.getState().styles.find((x) => x.id === id);
  if (!style) return Promise.resolve();
  return confirmThen(
    {
      title: `Delete the style “${style.name}”?`,
      body: 'Text that uses it keeps its look; only the saved style goes.',
      action: 'Delete style',
    },
    () => useTextStylesStore.getState().remove(id),
  );
}

/** Remove an imported sound desk profile (the built-in ones stay). */
export function removeDeskProfile(id: string): Promise<void> {
  const s = useDeskStore.getState();
  const profile = s.custom.find((p) => p.id === id);
  if (!profile) return Promise.resolve();
  return confirmThen(
    {
      title: `Remove the desk profile “${profile.name}”?`,
      body: 'Import its file again to use that desk.',
      action: 'Remove profile',
    },
    () => {
      const now = useDeskStore.getState();
      now.set({
        custom: now.custom.filter((p) => p.id !== id),
        ...(now.profile === id ? { profile: DEFAULT_DESK_PROFILE } : {}),
      });
    },
  );
}

/**
 * Put a channel's EQ back as a new channel of its kind starts (a voice: flat bands, a little air
 * on top, rumble cut; anything else: flat, no cuts). The EQ switch keeps its place.
 */
export function resetChannelEq(channelId: string): Promise<void> {
  const ch = useMixerStore.getState().channels.find((c) => c.id === channelId);
  if (!ch || ch.locked) return Promise.resolve();
  return confirmThen(
    {
      title: `Reset ${ch.name}’s EQ?`,
      body: 'Every band, the low cut and the high cut go back to how a new channel starts. Save it as a preset first to keep it.',
      action: 'Reset EQ',
    },
    () => {
      const now = useMixerStore.getState().channels.find((c) => c.id === channelId);
      if (!now || now.locked) return;
      const { eq } = startingProcessing(now.kind);
      useMixerStore.getState().update(channelId, { eq: { ...eq, on: now.eq.on } });
    },
  );
}

/** Put a channel's gate and compressor back as a new channel of its kind starts. */
export function resetChannelDynamics(channelId: string): Promise<void> {
  const ch = useMixerStore.getState().channels.find((c) => c.id === channelId);
  if (!ch || ch.locked) return Promise.resolve();
  return confirmThen(
    {
      title: `Reset ${ch.name}’s dynamics?`,
      body: 'The gate and compressor go back to how a new channel starts. Save it as a preset first to keep it.',
      action: 'Reset dynamics',
    },
    () => {
      const now = useMixerStore.getState().channels.find((c) => c.id === channelId);
      if (!now || now.locked) return;
      const { comp, gate } = startingProcessing(now.kind);
      useMixerStore.getState().update(channelId, { comp, gate });
    },
  );
}

/**
 * Disable a Mic/Aux slot (Settings › Audio): its mixer channel goes, with its EQ, dynamics, name
 * and routing. Asks first.
 */
export function disableInputSlot(slot: number): Promise<void> {
  const ch = useMixerStore.getState().channels.find((c) => c.id === slotChannelId(slot));
  if (!ch) return Promise.resolve();
  return confirmThen(
    {
      title: `Disable ${ch.name}?`,
      body: 'Its mixer channel goes, with its EQ, dynamics and routing. Picking a device again starts it fresh.',
      action: 'Disable',
    },
    () => useMixerStore.getState().setSlot(slot, null),
  );
}

/** Put the panels back where they started. Asks first. */
export function resetLayout(): Promise<void> {
  return confirmThen(
    {
      title: 'Reset the layout?',
      body: 'Every panel goes back to where it started, at its first size.',
      action: 'Reset layout',
    },
    () => useLayoutStore.getState().reset(),
  );
}

/** Put every advanced encoder setting back to its default. Asks first. */
export function resetEncoding(): Promise<void> {
  return confirmThen(
    {
      title: 'Reset the encoder settings?',
      body: 'Rate control, keyframes, preset, profile and the rest go back to their defaults.',
      action: 'Reset',
    },
    () => usePrefsStore.getState().resetEncoding(),
  );
}
