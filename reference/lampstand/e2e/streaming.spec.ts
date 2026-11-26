// Lampstand's end-to-end tests of streaming, recording, inputs, the mixer and NDI, extracted
// from apps/desktop/e2e/smoke.spec.ts on 2026-11-23 with the file's shared set-up (imports,
// launch, helpers). They share one running app and run in order. Reference only.

import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { createSocket } from 'node:dgram';
import { createHash } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { decodeOsc, encodeOsc } from '@lampstand/core';
import { controlWindow } from './controlWindow';

/**
 * Core Sunday flow (§19.2): quick bar → preview → go live → verify the output window DOM,
 * then crash the control renderer and verify the output keeps showing the verse.
 */
let app: ElectronApplication;
let control: Page;
let dir: string;

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lampstand-e2e-'));
  // Seed one image into the library so media flows can be tested without a file dialog.
  const mediaDir = join(dir, 'library', 'media');
  mkdirSync(join(mediaDir, '.meta'), { recursive: true });
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  writeFileSync(join(mediaDir, 'seed-image.png'), png);
  const now = new Date().toISOString();
  // A 6-second test video (e2e/fixtures/clip.mp4) for the video transport.
  const clip = readFileSync(join(__dirname, 'fixtures', 'clip.mp4'));
  writeFileSync(join(mediaDir, 'seed-clip.mp4'), clip);
  writeFileSync(
    join(mediaDir, '.meta', 'seed-clip.media.json'),
    JSON.stringify({
      id: 'seed-clip',
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      name: 'Seed clip',
      kind: 'video',
      fileName: 'seed-clip.mp4',
      mimeType: 'video/mp4',
      sizeBytes: clip.length,
      hasThumbnail: false,
      isBackground: false,
      tags: [],
    }),
  );
  writeFileSync(
    join(mediaDir, '.meta', 'seed-image.media.json'),
    JSON.stringify({
      id: 'seed-image',
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      name: 'Seed image',
      kind: 'image',
      fileName: 'seed-image.png',
      mimeType: 'image/png',
      sizeBytes: png.length,
      hasThumbnail: false,
      isBackground: false,
      tags: [],
    }),
  );
  // Two short tones for the Audio tab (a playlist plays one into the next).
  const tone = (seconds: number, hz: number): Buffer => {
    const rate = 8000;
    const n = Math.round(seconds * rate);
    const wav = Buffer.alloc(44 + n * 2);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(36 + n * 2, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20); // PCM
    wav.writeUInt16LE(1, 22); // mono
    wav.writeUInt32LE(rate, 24);
    wav.writeUInt32LE(rate * 2, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++)
      wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 3000), 44 + i * 2);
    return wav;
  };
  for (const [id, name, secs, hz] of [
    ['seed-tone-a', 'Seed tone A', 1.5, 440],
    ['seed-tone-b', 'Seed tone B', 4, 660],
  ] as const) {
    const bytes = tone(secs, hz);
    writeFileSync(join(mediaDir, `${id}.wav`), bytes);
    writeFileSync(
      join(mediaDir, '.meta', `${id}.media.json`),
      JSON.stringify({
        id,
        schemaVersion: 1,
        createdAt: now,
        updatedAt: now,
        name,
        kind: 'audio',
        fileName: `${id}.wav`,
        mimeType: 'audio/wav',
        sizeBytes: bytes.length,
        hasThumbnail: false,
        isBackground: false,
        tags: [],
      }),
    );
  }
  const env = {
    ...process.env,
    LAMPSTAND_USER_DATA: join(dir, 'user'),
    LAMPSTAND_LIBRARY: join(dir, 'library'),
    LAMPSTAND_RECORDINGS: join(dir, 'recordings'),
    NODE_ENV: 'test',
  };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  // Chromium's fake camera and microphone stand in for real devices (no OS prompt, no hardware).
  app = await electron.launch({
    args: ['.', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    cwd: join(__dirname, '..'),
    env,
  });
  const mainOutput: string[] = [];
  app.process().stdout?.on('data', (d: Buffer) => mainOutput.push(d.toString()));
  app.process().stderr?.on('data', (d: Buffer) => mainOutput.push(d.toString()));
  control = await controlWindow(app);
  const pageErrors: string[] = [];
  control.on('pageerror', (e) => pageErrors.push(e.message));
  try {
    await control.waitForSelector('text=Sample Sunday service', { timeout: 30_000 });
  } catch (e) {
    // Startup diagnostics: what windows exist, what the page shows, and what main logged.
    const windows = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((w) => ({
        title: w.getTitle(),
        url: w.webContents.getURL(),
        visible: w.isVisible(),
        crashed: w.webContents.isCrashed(),
      })),
    );
    const body = await control
      .evaluate(() => document.body.innerText.slice(0, 500))
      .catch((err: unknown) => `<unavailable: ${String(err)}>`);
    console.log(
      'STARTUP FAILURE\nwindows:',
      JSON.stringify(windows),
      '\npage url:',
      control.url(),
      '\nbody:',
      body,
      '\npage errors:',
      JSON.stringify(pageErrors),
      '\nmain output:\n',
      mainOutput.join('').slice(-4000),
    );
    throw e;
  }
});

/** Helper processes a test starts (the stand-in RTMP server), stopped even if the test fails. */
const helpers: ChildProcess[] = [];

test.afterAll(async () => {
  for (const h of helpers) if (h.exitCode === null) h.kill();
  await app.close().catch(() => undefined);
  // LAMPSTAND_KEEP=1 keeps the library and logs to look at after a run.
  if (!process.env.LAMPSTAND_KEEP) rmSync(dir, { recursive: true, force: true });
  else console.log('KEPT', dir);
});

/** Switch the workspace: Show/Edit/Reflow/Bible in the toolbar, Themes = Theme, Stage under More. */
const mode = async (name: 'Show' | 'Edit' | 'Reflow' | 'Bible' | 'Themes' | 'Stage') => {
  const nav = control.getByRole('navigation', { name: 'Workspace' });
  if (name === 'Themes') {
    await control.getByRole('banner').getByRole('button', { name: 'Theme', exact: true }).click();
    return;
  }
  if (name === 'Stage') {
    await nav.getByRole('button', { name: 'More' }).click();
    await control.getByRole('menuitem', { name }).click();
    return;
  }
  const tab = nav.getByRole('button', { name, exact: true });
  if ((await tab.getAttribute('aria-pressed')) !== 'true') await tab.click();
};
/**
 * Open a bin: Media and Backgrounds are in the media bin under the slides (opened from the
 * toolbar); Props, Messages and Timers are show-control tabs under the output monitor.
 */
const binTab = async (name: string) => {
  if (name === 'Media' || name === 'Backgrounds') {
    // The bin's library views: "All media" and "Backgrounds".
    const label = name === 'Media' ? 'All media' : name;
    const bin = control.getByRole('region', { name: 'Bin' });
    if ((await bin.count()) === 0)
      await control.getByRole('banner').getByRole('button', { name: 'Media', exact: true }).click();
    // Its categories are in the left column's media sidebar.
    const cat = control
      .getByRole('navigation', { name: 'Media library' })
      .getByRole('button', { name: label, exact: true });
    if ((await cat.getAttribute('aria-pressed')) !== 'true') await cat.click();
    return;
  }
  const tab = control
    .getByRole('region', { name: 'Show controls' })
    .getByRole('tab', { name, exact: true });
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
};
/** "Preview first": clicks load Preview and Space sends it, instead of clicks going live. */
const previewFirst = async (on: boolean) => {
  const sw = control.getByRole('switch', { name: 'Preview first' });
  if ((await sw.getAttribute('aria-checked')) !== String(on)) await sw.click();
};

/**
 * The open playlist's items in the sidebar. The sidebar lists either a library's songs or the
 * playlist, so pick the playlist in the outline first when a library is showing.
 */
const servicePlan = async () => {
  const plan = control.getByRole('region', { name: 'Service plan' });
  if ((await plan.count()) === 0)
    await control
      .getByRole('region', { name: 'Library' })
      .getByRole('button', { name: 'Sample Sunday service', exact: true })
      .click();
  return plan;
};

/** Add something to the service plan from its "+ Add" menu. */
/** A slide card's own button (not the pencil beside it that opens it in Edit). */
const SLIDE = /^(?!Edit slide)/;

const addToPlan = async (name: string) => {
  await (await servicePlan()).getByRole('button', { name: 'Add', exact: true }).click();
  await control.getByRole('menuitem', { name, exact: true }).click();
};

/** Say yes in the app's confirmation dialog (the button that does it, e.g. "Delete"). */
const answer = async (button: string) => {
  const dialog = control.getByRole('dialog');
  await dialog.getByRole('button', { name: button, exact: true }).click();
  await expect(dialog).toHaveCount(0);
};

const outputPage = async (): Promise<Page> => {
  for (let i = 0; i < 50; i++) {
    const p = app.windows().find((w) => w.url().includes('/output/') && !w.isClosed());
    if (p) return p;
    await new Promise((r) => setTimeout(r, 200));
  }
  const titles = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => w.webContents.getURL()),
  );
  throw new Error(
    `output window did not open; windows: ${JSON.stringify(titles)} pages: ${JSON.stringify(app.windows().map((w) => w.url()))}`,
  );
};

test('inputs: a camera goes live under the words; an audio input plays with a level meter', async () => {
  const out = await outputPage();
  await binTab('Media');
  await control
    .getByRole('navigation', { name: 'Media library' })
    .getByRole('button', { name: 'Video input', exact: true })
    .click();
  const bin = control.getByRole('region', { name: 'Bin' });
  const camera = bin.getByRole('button', { name: /^Put .* on Preview \(1\)$/ });
  await expect(camera).toBeVisible({ timeout: 10_000 });
  // The switcher: a click puts it on Preview; Cut takes it to the screen.
  await camera.click();
  const switcher = bin.getByRole('region', { name: 'Switcher' });
  await expect(camera).toHaveAttribute('aria-pressed', 'true');
  await switcher.getByRole('button', { name: /^Cut/ }).click();
  // The output opens the camera itself, under the slide's words.
  const feed = out.locator('.ls-layer-input > .ls-input video');
  await expect
    .poll(() => feed.evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 10_000 })
    .toBeGreaterThan(0);
  await expect(out.locator('.ls-layer-content .ls-text').last()).toContainText('For God so loved');
  // Its settings apply straight away while it's live: mirror it, fit the whole picture.
  await bin
    .getByRole('listitem')
    .getByRole('button', { name: /settings$/ })
    .first()
    .click();
  await control.getByRole('menuitemcheckbox', { name: 'Mirror' }).click();
  await control.getByRole('menuitemradio', { name: 'Fit (whole picture)' }).click();
  await control.keyboard.press('Escape');
  await expect
    .poll(() =>
      out
        .locator('.ls-layer-input video')
        .evaluate((v) => [getComputedStyle(v).transform, getComputedStyle(v).objectFit]),
    )
    .toEqual(['matrix(-1, 0, 0, 1, 0, 0)', 'contain']);
  // Saved with the app's settings (so every window, the stream and NDI agree), not per window.
  await expect
    .poll(async () => {
      const r = await control.evaluate(() => window.lampstand.query('settings.get'));
      return r.ok ? Object.values(r.value.cameras).map((c) => [c.mirror, c.fit]) : null;
    })
    .toEqual([[true, 'contain']]);
  // Picture-in-picture: the same camera in a corner box.
  await switcher.getByRole('combobox', { name: 'Picture-in-picture camera' }).click();
  await control.getByRole('option').nth(1).click();
  await expect(out.locator('.ls-pip video')).toHaveCount(1);
  await control.waitForTimeout(400);
  await control.screenshot({ path: 'test-results/33-video-input.png' });
  await switcher.getByRole('combobox', { name: 'Picture-in-picture camera' }).click();
  await control.getByRole('option', { name: 'Off', exact: true }).click();
  await expect(out.locator('.ls-pip')).toHaveCount(0);
  // Back to the defaults for the tests after this one.
  await bin
    .getByRole('listitem')
    .getByRole('button', { name: /settings$/ })
    .first()
    .click();
  await control.getByRole('menuitem', { name: 'Reset to defaults' }).click();
  // The same settings live in Settings › Video: mirroring there flips the live camera too.
  await control.getByTitle('Settings', { exact: true }).click();
  await control
    .getByRole('navigation', { name: 'Settings' })
    .getByRole('button', { name: 'Video', exact: true })
    .click();
  await expect(control.getByRole('heading', { name: 'Video', exact: true })).toBeVisible();
  await control
    .getByRole('switch', { name: /^Mirror / })
    .first()
    .click();
  await expect
    .poll(() => out.locator('.ls-layer-input video').evaluate((v) => getComputedStyle(v).transform))
    .toBe('matrix(-1, 0, 0, 1, 0, 0)');
  await control.waitForTimeout(300);
  await control.screenshot({ path: 'test-results/33-settings-video.png' });
  await control.getByRole('button', { name: 'Reset to defaults' }).first().click();
  await control.keyboard.press('Escape');
  // The camera switch (under the Live monitor while a camera is up) cuts to another, or Off.
  const cameraOnScreen = control.getByRole('combobox', { name: 'Camera on screen' }).first();
  await expect(cameraOnScreen).toBeVisible();
  await cameraOnScreen.click();
  await control.getByRole('option', { name: 'Off', exact: true }).click();
  await expect(feed).toHaveCount(0);
  // Scenes for the screens, under the monitor (the same strip as the stream's): each camera once
  // (no "+ slide" / "+ words" doubles), behind the words as they are; the lower third is its own
  // switch, and the camera stays on when it's turned on.
  const screenScenes = control.getByRole('group', { name: 'Scene: what the screens show' });
  await screenScenes.getByRole('radio', { name: 'Cameras' }).click();
  const cameraTiles = screenScenes.locator('[data-scene^="cameraWords:"]');
  await expect(cameraTiles.first()).toBeVisible();
  const names = await cameraTiles.evaluateAll((els) =>
    els.map((e) => e.getAttribute('aria-label')),
  );
  expect(new Set(names).size).toBe(names.length);
  expect(names.some((n) => / \+ (words|slide)$/.test(n ?? ''))).toBe(false);
  await cameraTiles.first().click();
  await expect
    .poll(() => feed.evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 10_000 })
    .toBeGreaterThan(0);
  await expect(cameraTiles.first()).toHaveAttribute('aria-pressed', 'true');
  await control.getByRole('switch', { name: 'Lower third on the screens' }).click();
  await expect
    .poll(async () => {
      const r = await control.evaluate(() => window.lampstand.query('live.get'));
      return r.ok ? !!r.value.lowerThird : null;
    })
    .toBe(true);
  await expect(cameraTiles.first()).toHaveAttribute('aria-pressed', 'true');
  await control.waitForTimeout(400);
  await control.screenshot({ path: 'test-results/33-screen-scenes.png' });
  await screenScenes.getByRole('radio', { name: 'Slides' }).click();
  await screenScenes.getByRole('button', { name: 'Slides', exact: true }).click();
  await expect(feed).toHaveCount(0);
  // The slides keep the lower third too, until it's switched off.
  await control.getByRole('switch', { name: 'Lower third on the screens' }).click();
  await expect
    .poll(async () => {
      const r = await control.evaluate(() => window.lampstand.query('live.get'));
      return r.ok ? !!r.value.lowerThird : null;
    })
    .toBe(false);

  // Audio inputs, in the Audio tab: a level meter that moves, and where each one goes.
  await binTab('Audio');
  const panel = control.getByRole('region', { name: 'Audio inputs' });
  const meter = panel.getByRole('meter').first();
  await expect
    .poll(async () => Number(await meter.getAttribute('aria-valuenow')), { timeout: 10_000 })
    .toBeGreaterThan(0);
  // Choose which inputs show: leave one out (it goes from the list), then bring it back.
  const rows = panel.getByRole('listitem');
  const before = await rows.count();
  await panel.getByRole('button', { name: 'Choose' }).click();
  const ticks = control.getByRole('menuitemcheckbox');
  await expect(ticks.first()).toBeChecked();
  await ticks.last().click();
  await expect(ticks.last()).not.toBeChecked();
  await control.keyboard.press('Escape');
  await expect(rows).toHaveCount(before - 1);
  await panel.getByRole('button', { name: 'Choose' }).click();
  await ticks.last().click();
  await control.keyboard.press('Escape');
  await expect(rows).toHaveCount(before);
  // To the stream: it becomes a channel on the mixer that the stream hears, and the room doesn't
  // (the desk already puts it in the room).
  await panel
    .getByRole('button', { name: /^Send .* to the stream$/ })
    .first()
    .click();
  const channel = async () => {
    const r = await control.evaluate(() => window.lampstand.query('live.get'));
    return r.ok ? (r.value.mixer.channels.find((c) => c.kind === 'input') ?? null) : null;
  };
  await expect.poll(async () => (await channel())?.stream).toBe(true);
  expect((await channel())?.room).toBe(false);
  // The room as well, and off again.
  const room = panel.getByRole('button', { name: /^Play .* through the room$/ }).first();
  await room.click();
  await expect.poll(async () => (await channel())?.room).toBe(true);
  await room.click();
  await expect.poll(async () => (await channel())?.room).toBe(false);
  // The same inputs are a source in the media sidebar, across the full width.
  await control
    .getByRole('navigation', { name: 'Media library' })
    .getByRole('button', { name: 'Audio input', exact: true })
    .click();
  await expect(
    control.getByRole('region', { name: 'Bin' }).getByRole('region', { name: 'Audio inputs' }),
  ).toBeVisible();
});

test('mixer: a desk along the bottom; faders, mute and routing change the live mix', async () => {
  const live = async () => {
    const r = await control.evaluate(() => window.lampstand.query('live.get'));
    if (!r.ok) throw new Error('live.get');
    return r.value.mixer;
  };
  await control.getByRole('button', { name: 'Show or hide the mixer' }).click();
  const mixer = control.getByRole('region', { name: 'Mixer' });
  await expect(mixer).toBeVisible();
  const tracks = mixer.getByRole('region', { name: 'Tracks', exact: true });
  // Keys move a fader in dB; the room hears it.
  const fader = tracks.getByRole('slider', { name: 'Tracks level' });
  await fader.focus();
  await control.keyboard.press('Shift+ArrowDown');
  await expect
    .poll(async () => (await live()).channels.find((c) => c.id === 'tracks')?.gainDb)
    .toBe(-6);
  await tracks.getByRole('button', { name: 'Mute Tracks' }).click();
  await tracks.getByRole('button', { name: 'Send Tracks to the stream' }).click();
  await expect
    .poll(async () => {
      const c = (await live()).channels.find((x) => x.id === 'tracks');
      return [c?.mute, c?.stream];
    })
    .toEqual([true, false]);
  // The channel editor: EQ and the compressor.
  await tracks.getByRole('button', { name: 'Edit Tracks' }).click();
  const editor = mixer.getByRole('complementary', { name: 'Tracks settings' });
  await editor.getByRole('switch', { name: /cut rumble/ }).click();
  await editor.getByRole('switch', { name: 'Tracks compressor' }).click();
  await expect
    .poll(async () => {
      const c = (await live()).channels.find((x) => x.id === 'tracks');
      return [c?.hpf, c?.comp.on];
    })
    .toEqual([true, true]);
  await expect(mixer.getByRole('meter', { name: 'Room meter' })).toBeVisible();
  await control.waitForTimeout(300);
  await control.screenshot({ path: 'test-results/40-mixer.png' });
  // Back to how it was, for the tests after this one.
  await control.evaluate(async () => {
    await window.lampstand.command({ type: 'live.mixer', payload: { action: 'reset' } });
    await window.lampstand.command({
      type: 'live.mixer',
      payload: { action: 'channel', id: 'tracks', patch: { stream: true } },
    });
  });
  await expect
    .poll(async () => (await live()).channels.find((c) => c.id === 'tracks')?.gainDb)
    .toBe(0);
  await mixer.getByRole('button', { name: 'Close the mixer' }).click();
  await expect(mixer).toHaveCount(0);
});

test('NDI: feeds in Settings, and a clear way to get the runtime when it is missing', async () => {
  await control.getByRole('button', { name: 'Settings', exact: true }).click();
  const nav = control.getByRole('navigation', { name: 'Settings' });
  await nav.getByRole('button', { name: 'NDI' }).click();
  await expect(control.getByRole('heading', { name: 'NDI', exact: true })).toBeVisible();
  const ready = await control.evaluate(async () => {
    const r = await window.lampstand.query('ndi.status');
    return r.ok && r.value.available;
  });
  if (!ready) await expect(control.getByRole('button', { name: 'Get NDI Tools' })).toBeVisible();
  const feeds = control.locator('section[data-section="Feeds"]');
  await feeds.getByRole('button', { name: 'Words (alpha)' }).click();
  const feed = control.getByRole('region', { name: 'Lampstand (Words (alpha))' });
  await expect(feed).toBeVisible();
  await expect(feed.getByRole('radio', { name: 'Words (alpha)' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await control.waitForTimeout(300);
  await control.screenshot({ path: 'test-results/41-settings-ndi.png' });
  await feed.getByRole('button', { name: /^Remove / }).click();
  await expect(feed).toHaveCount(0);
  await control.keyboard.press('Escape');
});

test('recording: Lampstand records the stream picture and sound to a file', async () => {
  const cmd = (type: string, payload: unknown) =>
    control.evaluate(([t, p]) => window.lampstand.command({ type: t, payload: p }), [
      type,
      payload,
    ] as const);
  const status = () =>
    control.evaluate(async () => {
      const r = await window.lampstand.query('stream.status');
      return r.ok ? r.value : null;
    });
  // Something on screen, so the recording has a picture (the stream draws the program).
  await control.keyboard.press(process.platform === 'darwin' ? 'Meta+K' : 'Control+K');
  await control.keyboard.type('jn 3 16');
  await expect(control.getByRole('option').first()).toContainText('John 3:16');
  await control.keyboard.press('Shift+Enter');
  // A looping track too, so the recording has real sound (checked below).
  await cmd('live.audio', { action: 'play', mediaId: 'seed-tone-b', loop: true });
  await cmd('stream.start', { record: true });
  await expect.poll(async () => (await status())?.state, { timeout: 15_000 }).toBe('live');
  // The room hears it too: the Room mix's meter moves (it reads the main output's real mix).
  await control.getByRole('button', { name: 'Show or hide the mixer' }).click();
  const roomMeter = control
    .getByRole('region', { name: 'Mixer' })
    .getByRole('meter', { name: 'Room meter' });
  await expect
    .poll(async () => Number(await roomMeter.getAttribute('aria-valuenow')), { timeout: 10_000 })
    .toBeGreaterThan(-50);
  await control.getByRole('button', { name: 'Close the mixer' }).click();
  await control.waitForTimeout(3_000);
  const s = await status();
  expect(s?.recording).toBe(true);
  expect(s?.fps).toBeGreaterThan(10);
  await cmd('stream.stop', { record: true });
  await expect.poll(async () => (await status())?.state).toBe('idle');
  const folder = join(dir, 'recordings');
  const [file] = readdirSync(folder).filter((f) => f.endsWith('.mp4'));
  expect(file).toMatch(/^Lampstand \d{4}-\d\d-\d\d \d\d-\d\d\.mp4$/);
  const path = join(folder, file!);
  expect(statSync(path).size).toBeGreaterThan(5_000);
  const probe = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', path],
    {
      encoding: 'utf8',
    },
  );
  expect(probe).toContain('h264');
  expect(probe).toContain('aac');
  const duration = Number(
    execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
      {
        encoding: 'utf8',
      },
    ),
  );
  expect(duration).toBeGreaterThan(2.5);
  // A frame from the middle isn't black: the slide was drawn into the stream.
  const gray = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-ss',
    '2',
    '-i',
    path,
    '-frames:v',
    '1',
    '-vf',
    'scale=64:36',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'gray',
    '-',
  ]);
  const mean = gray.reduce((a, b) => a + b, 0) / gray.length;
  expect(mean).toBeGreaterThan(8);
  // And it isn't silent: the track's sound went through the stream mix into the file. (It used
  // to be pure silence: the sound tap and the media's sound were both blocked.)
  const volume = spawnSync(
    'ffmpeg',
    ['-v', 'info', '-i', path, '-af', 'volumedetect', '-vn', '-f', 'null', '-'],
    { encoding: 'utf8' },
  ).stderr;
  const meanDb = Number(/mean_volume: ([-\d.]+) dB/.exec(volume)?.[1] ?? -99);
  expect(meanDb).toBeGreaterThan(-45);
  await cmd('live.audio', { action: 'stop' });
});

test('livestream: set up a destination, go live from the Live console, end it', async () => {
  // A local RTMP server stands in for YouTube: it saves what it receives.
  const got = join(dir, 'got.flv');
  const server = spawn('ffmpeg', [
    '-v',
    'error',
    '-listen',
    '1',
    '-i',
    'rtmp://127.0.0.1:19350/live/test',
    '-c',
    'copy',
    '-y',
    got,
  ]);
  helpers.push(server);
  // What the stand-in server says, to explain a stream it never received.
  let serverLog = '';
  server.stderr.on('data', (d: Buffer) => (serverLog += d.toString()));
  await control.waitForTimeout(800);
  // Settings › Streaming: add a custom RTMP destination.
  await control.getByTitle('Settings', { exact: true }).click();
  await control
    .getByRole('navigation', { name: 'Settings' })
    .getByRole('button', { name: 'Streaming' })
    .click();
  await expect(control.getByRole('heading', { name: 'Streaming', exact: true })).toBeVisible();
  await control.getByRole('button', { name: 'Custom RTMP', exact: true }).click();
  const url = control.getByRole('textbox', { name: 'Server address (RTMP)' });
  await url.fill('rtmp://127.0.0.1:19350/live/test');
  await url.press('Tab');
  // The key field never shows a saved key back.
  const key = control.getByLabel(/^Stream key for/);
  await expect(key).toHaveAttribute('type', 'password');
  await control.waitForTimeout(600);
  await control.screenshot({ path: 'test-results/40-settings-streaming.png' });
  await control.keyboard.press('Escape');
  // The Live console, docked beside the output: the real stream picture shows before going
  // live (the stream window is ready, nothing is encoding yet).
  await control.getByRole('button', { name: 'Livestream and recording' }).click();
  const live = control.getByRole('region', { name: 'Live', exact: true });
  await expect(live).toBeVisible();
  await expect(live.getByRole('img', { name: 'What the stream shows' })).toBeVisible({
    timeout: 15_000,
  });
  const stream = () =>
    control.evaluate(async () => {
      const r = await window.lampstand.query('stream.status');
      return r.ok ? r.value : null;
    });
  expect((await stream())?.state).toBe('idle');
  expect((await stream())?.ready).toBe(true);
  // Before going live, the mics already show on the stream's meter (to check they work).
  const left = live.getByRole('meter', { name: 'Stream sound, left' });
  await expect
    .poll(async () => Number(await left.getAttribute('aria-valuenow')), { timeout: 15_000 })
    .toBeGreaterThan(-60);
  // Go live (confirmed): the destination goes live, and the health panel fills in.
  await live.getByRole('button', { name: 'Go live' }).click();
  await answer('Go live');
  await expect(live.getByRole('status')).toHaveText(/Live/, { timeout: 20_000 });
  await expect(live.getByText('Frame rate')).toBeVisible();
  await expect(live.getByRole('group', { name: 'Stream readouts' })).toContainText(/\d+ fps/);
  await expect
    .poll(async () => (await stream())?.health?.history.fps.length ?? 0, { timeout: 10_000 })
    .toBeGreaterThan(1);
  await control.waitForTimeout(1_500);
  await control.screenshot({ path: 'test-results/41-live-console.png' });
  // The stream's sound shows over its picture, left and right.
  await expect(live.getByRole('group', { name: "The stream's sound" })).toBeVisible();
  // A scene sets what the stream shows in one click.
  const picture = async () => {
    const r = await control.evaluate(() => window.lampstand.query('settings.get'));
    return r.ok ? `${r.value.stream.picture.background} ${r.value.stream.picture.words}` : '';
  };
  const scenes = live.getByRole('group', { name: 'Scene: what the stream shows' });
  await scenes.getByRole('button', { name: 'Words on black' }).click();
  await expect.poll(picture).toBe('black full');
  await expect(scenes.getByRole('button', { name: 'Words on black' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // One "Main screen" scene; the lower third is its own switch (and stays on across scenes).
  await scenes.getByRole('button', { name: 'Main screen' }).click();
  await expect.poll(picture).toBe('program full');
  await live.getByRole('switch', { name: 'Lower third on the stream' }).click();
  await expect.poll(picture).toBe('program lowerThird');
  // The switcher's program, and mirroring a screen (the stage display), are scenes too.
  const mirror = async () => {
    const r = await control.evaluate(() => window.lampstand.query('settings.get'));
    return r.ok ? r.value.stream.picture.mirror : '';
  };
  await scenes.getByRole('radio', { name: 'Cameras' }).click();
  await scenes.getByRole('button', { name: 'Switcher', exact: true }).click();
  await expect.poll(picture).toBe('switcher lowerThird');
  await live.getByRole('switch', { name: 'Lower third on the stream' }).click();
  await expect.poll(picture).toBe('switcher none');
  // Send to stream (on the live monitor): the screens go on the stream; again, it goes back.
  const sendToStream = control.getByRole('button', { name: 'Send to stream' });
  await sendToStream.click();
  await expect.poll(picture).toBe('program full');
  await control.getByRole('button', { name: 'On stream · Undo' }).click();
  await expect.poll(picture).toBe('switcher none');
  // Cover: the stream shows the cover picture until shown again.
  const covered = async () => (await stream())?.covered;
  await live.getByRole('button', { name: 'Cover', exact: true }).click();
  await expect.poll(covered).toBe(true);
  await control.waitForTimeout(600);
  await control.screenshot({ path: 'test-results/41f-live-covered.png' });
  await live.getByRole('button', { name: 'Uncover' }).click();
  await expect.poll(covered).toBe(false);
  await scenes.getByRole('radio', { name: 'Screens' }).click();
  await scenes.getByRole('button', { name: 'Stage display' }).click();
  await expect.poll(mirror).toBe('stage');
  await control.waitForTimeout(800);
  await control.screenshot({ path: 'test-results/41c-live-scenes.png' });
  await scenes.getByRole('radio', { name: 'Slides' }).click();
  await scenes.getByRole('button', { name: 'Main screen' }).click();
  await expect.poll(mirror).toBe('own');
  await live.getByRole('switch', { name: 'Lower third on the stream' }).click();
  await expect.poll(picture).toBe('program lowerThird');
  // The scenes fold away (and come back) with the arrow beside them.
  // Folded, the strip keeps only its header (the tiles go).
  await live.getByRole('button', { name: 'Hide the scenes' }).click();
  await expect(scenes.getByRole('button', { name: 'Main screen' })).toBeHidden();
  await live.getByRole('button', { name: 'Show the scenes' }).click();
  await expect(scenes.getByRole('button', { name: 'Main screen' })).toBeVisible();
  // A muted stream is called out (viewers would hear nothing), and Unmute fixes it.
  await live.getByRole('button', { name: 'Mute Stream' }).click();
  const silent = live.getByRole('alert').filter({ hasText: 'The stream is muted' });
  await expect(silent).toBeVisible({ timeout: 20_000 });
  await control.screenshot({ path: 'test-results/41b-live-silent.png' });
  await silent.getByRole('button', { name: 'Unmute' }).click();
  await expect
    .poll(async () => {
      const r = await control.evaluate(() => window.lampstand.query('live.get'));
      return r.ok ? r.value.mixer.stream.mute : null;
    })
    .toBe(false);
  // Turned right down, the levels are named as the reason, and one click puts them back.
  const streamGain = async () => {
    const r = await control.evaluate(() => window.lampstand.query('live.get'));
    return r.ok ? r.value.mixer.stream.gainDb : null;
  };
  await control.evaluate(() =>
    window.lampstand.command({
      type: 'live.mixer',
      payload: { action: 'bus', bus: 'stream', patch: { gainDb: -40 } },
    }),
  );
  await expect.poll(streamGain).toBe(-40);
  const low = live.getByRole('alert').filter({ hasText: 'turned right down' });
  await expect(low).toBeVisible({ timeout: 20_000 });
  await expect(low).toContainText('the stream −40.0 dB');
  await low.getByRole('button', { name: 'Turn up to 0 dB' }).click();
  await expect.poll(streamGain).toBe(0);
  // A second input (a sound card) on the mixer but not sent to the stream: still one mic row in
  // the console. Picking it there sends it to the stream instead of the first mic, each mic
  // keeping its own level (the first comes off the stream with its settings intact).
  const mics = await control.evaluate(async () =>
    (await navigator.mediaDevices.enumerateDevices())
      .filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default')
      .map((d) => ({ id: d.deviceId, label: d.label })),
  );
  const inputs = async () => {
    const r = await control.evaluate(() => window.lampstand.query('live.get'));
    return r.ok ? r.value.mixer.channels.filter((c) => c.kind === 'input') : [];
  };
  const firstMic = (await inputs()).find((c) => c.stream);
  const spare = mics.find((m) => m.id !== firstMic?.deviceId);
  expect(firstMic && spare).toBeTruthy(); // the test machine has two (fake) mics
  if (firstMic && spare) {
    await control.evaluate(
      (d) =>
        window.lampstand.command({
          type: 'live.mixer',
          payload: { action: 'add', deviceId: d.id, name: d.label, room: false, stream: false },
        }),
      spare,
    );
    await expect.poll(async () => (await inputs()).length).toBe(2);
    const sound = async () =>
      (await inputs()).map((c) => `${c.deviceId === spare.id ? 'spare' : 'first'}:${c.stream}`);
    const which = live.getByRole('combobox', { name: /^Which input / });
    await expect(which).toHaveCount(1);
    await which.click();
    await control.getByRole('option', { name: spare.label }).click();
    await expect.poll(sound).toEqual(['first:false', 'spare:true']);
    // The first mic kept its own input and settings; the console still has one row.
    expect((await inputs()).find((c) => c.id === firstMic.id)?.deviceId).toBe(firstMic.deviceId);
    await expect(which).toHaveCount(1);
    // And back again.
    await which.click();
    await control.getByRole('option', { name: firstMic.name }).click();
    await expect.poll(sound).toEqual(['first:true', 'spare:false']);
  }
  // The stream's lower third (Slides + lower third is on air): move it to the top left, let
  // the words spread wider, choose a size.
  const shows = live.getByRole('region', { name: 'Lower third on the stream' });
  await shows.scrollIntoViewIfNeeded();
  await shows.getByRole('radio', { name: 'Top left' }).click();
  await expect
    .poll(async () => {
      const r = await control.evaluate(() => window.lampstand.query('settings.get'));
      return r.ok ? r.value.stream.picture.wordsEdge : '';
    })
    .toBe('top');
  await shows.getByRole('slider', { name: 'Width' }).fill('95');
  await expect
    .poll(async () => {
      const r = await control.evaluate(() => window.lampstand.query('settings.get'));
      return r.ok ? r.value.stream.picture.wordsWidth : 0;
    })
    .toBe(95);
  await control.waitForTimeout(600);
  await control.screenshot({ path: 'test-results/41g-live-words-top.png' });
  await shows.getByRole('radio', { name: 'Bottom left' }).click();
  await shows.getByRole('button', { name: 'Auto', exact: true }).click();
  await expect(shows.getByRole('slider', { name: 'Size' })).toBeVisible();
  await expect
    .poll(async () => {
      const r = await control.evaluate(() => window.lampstand.query('settings.get'));
      return r.ok ? `${r.value.stream.picture.wordsAlign} ${r.value.stream.picture.wordsAuto}` : '';
    })
    .toBe('left false');
  await control.waitForTimeout(700);
  await control.screenshot({ path: 'test-results/41a-live-words.png' });
  await shows.getByRole('radio', { name: 'Bottom', exact: true }).click();
  await shows.getByRole('button', { name: 'Auto', exact: true }).click();
  // The stream's lower third in a theme made for it.
  await shows.getByRole('combobox', { name: 'Theme' }).click();
  await control.getByRole('option', { name: 'Stream lower third' }).click();
  await control.waitForTimeout(900);
  await control.screenshot({ path: 'test-results/41d-live-words-theme.png' });
  // Lower-third mode on the audience screens: the words move to the bottom in that theme.
  const lowerThird = control.getByRole('region', { name: 'Lower third on the screens' });
  await lowerThird.getByRole('switch', { name: 'Lower third on the screens' }).click();
  await lowerThird.getByRole('combobox', { name: 'Lower-third theme' }).click();
  await control.getByRole('option', { name: 'Modern lower third' }).click();
  await lowerThird.getByRole('radio', { name: 'Right' }).click();
  await expect
    .poll(async () => {
      const r = await control.evaluate(() => window.lampstand.query('live.get'));
      return r.ok ? `${r.value.lowerThird?.name} ${r.value.lowerThird?.text.align}` : null;
    })
    .toBe('Modern lower third right');
  await control.waitForTimeout(700);
  await control.screenshot({ path: 'test-results/41e-screens-lower-third.png' });
  await lowerThird.getByRole('switch', { name: 'Lower third on the screens' }).click();
  await shows.getByRole('combobox', { name: 'Theme' }).click();
  await control.getByRole('option', { name: /Each slide/ }).click();
  await live.getByRole('button', { name: 'End stream' }).click();
  await answer('End stream');
  await expect(live.getByRole('button', { name: 'Go live' })).toBeVisible({ timeout: 15_000 });
  await new Promise<void>((resolve) => {
    server.once('exit', () => resolve());
    setTimeout(() => {
      server.kill();
      resolve();
    }, 5_000);
  });
  if (!existsSync(got)) {
    const r = await control.evaluate(() => window.lampstand.query('stream.status'));
    throw new Error(
      `the server received nothing; it said: ${serverLog.slice(-800) || '(nothing)'}; destinations: ${JSON.stringify(r.ok ? r.value.destinations : null)}`,
    );
  }
  const probe = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', got],
    {
      encoding: 'utf8',
    },
  );
  expect(probe).toContain('h264');
  expect(probe).toContain('aac');
});

test('Live console: pops out into its own window, records from there, docks back', async () => {
  const live = control.getByRole('region', { name: 'Live', exact: true });
  await expect(live).toBeVisible();
  // Add a destination and its stream key right from the console.
  await live.getByRole('button', { name: 'Add', exact: true }).click();
  await control.getByRole('menuitem', { name: 'YouTube' }).click();
  const youtube = live.getByRole('listitem').filter({ hasText: 'YouTube' });
  await expect(youtube.getByText('Key needed')).toBeVisible();
  const keyField = live.getByLabel('Stream key for YouTube');
  await keyField.fill('abcd-1234-efgh-5678-ijkl');
  await keyField.press('Enter');
  await expect(youtube.getByText('Key needed')).toHaveCount(0);
  // A direct link: no key, just the receiver's address and port.
  await live.getByRole('button', { name: 'Add', exact: true }).click();
  await control.getByRole('menuitem', { name: 'Direct link' }).click();
  const direct = live.getByRole('listitem').filter({ hasText: 'Direct link' });
  await expect(direct.getByText('Address needed')).toBeVisible();
  await live.getByRole('textbox', { name: "Receiver's address" }).fill('192.168.1.50');
  await live.getByRole('textbox', { name: 'Port' }).fill('9000');
  await expect(direct.getByText('Address needed')).toHaveCount(0);
  await control.screenshot({ path: 'test-results/41b-live-destinations.png' });
  await live.getByRole('button', { name: 'Remove Direct link' }).click();
  await expect(direct).toHaveCount(0);
  // NDI has its own row, and quick settings sit under the destinations.
  await expect(live.getByRole('listitem').filter({ hasText: 'NDI' })).toBeVisible();
  await expect(live.getByRole('radiogroup', { name: 'Mode' })).toBeVisible();
  await youtube.getByRole('button', { name: /^Stream key and settings for YouTube/ }).click();
  await control.screenshot({ path: 'test-results/41c-live-key.png' });
  await live.getByRole('button', { name: 'Remove YouTube' }).click();
  await expect(youtube).toHaveCount(0);
  const opened = app.waitForEvent('window');
  await live
    .getByRole('button', { name: 'Open the Live console in its own window' })
    .first()
    .click();
  const win = await opened;
  await win.waitForLoadState('domcontentloaded');
  expect(win.url()).toContain('view=live');
  // Docked console gives way to the window.
  await expect(live).toHaveCount(0);
  const own = win.getByRole('region', { name: 'Live', exact: true });
  await expect(own).toBeVisible();
  await own.getByRole('button', { name: 'Record', exact: true }).click();
  await expect(own.getByRole('status')).toHaveText(/Recording/, { timeout: 20_000 });
  await win.waitForTimeout(1_500);
  await win.screenshot({ path: 'test-results/42-live-window.png' });
  await own.getByRole('button', { name: 'Stop recording' }).click();
  await expect(own.getByRole('button', { name: 'Record', exact: true })).toBeVisible({
    timeout: 15_000,
  });
  // Back into the main window.
  await own.getByRole('button', { name: 'Back into the main window' }).click();
  await expect(control.getByRole('region', { name: 'Live', exact: true })).toBeVisible();
  await control.getByRole('button', { name: 'Close the Live console' }).click();
});

test('Light mode: a smaller picture for modest computers', async () => {
  const set = (performance: string) =>
    control.evaluate(async (p) => {
      const r = await window.lampstand.query('settings.get');
      if (r.ok)
        await window.lampstand.command({
          type: 'settings.update',
          payload: { patch: { stream: { ...r.value.stream, performance: p } } },
        });
    }, performance);
  const status = () =>
    control.evaluate(async () => {
      const r = await window.lampstand.query('stream.status');
      return r.ok ? r.value : null;
    });
  await set('light');
  const folder = join(dir, 'recordings');
  await control.evaluate(() =>
    window.lampstand.command({ type: 'stream.start', payload: { record: true } }),
  );
  await expect.poll(async () => (await status())?.state, { timeout: 15_000 }).toBe('live');
  expect((await status())?.profile).toMatchObject({ mode: 'light', height: 540 });
  // This computer encodes on the GPU unless an ffmpeg encoder is chosen (the fallback below).
  expect(['gpu', 'cpu']).toContain((await status())?.pipeline);
  await control.waitForTimeout(2_500);
  await control.evaluate(() =>
    window.lampstand.command({ type: 'stream.stop', payload: { record: true } }),
  );
  await expect.poll(async () => (await status())?.state).toBe('idle');
  const [file] = readdirSync(folder)
    .filter((f) => f.endsWith('.mp4'))
    .sort((a, b) => statSync(join(folder, b)).mtimeMs - statSync(join(folder, a)).mtimeMs);
  const size = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v',
      '-show_entries',
      'stream=width,height',
      '-of',
      'csv=p=0',
      join(folder, file!),
    ],
    { encoding: 'utf8' },
  ).trim();
  expect(size).toBe('960,540');
  await set('auto');
});

test('the encoder restarts cleanly if it stops mid-recording', async () => {
  const status = () =>
    control.evaluate(async () => {
      const r = await window.lampstand.query('stream.status');
      return r.ok ? r.value : null;
    });
  await control.evaluate(() =>
    window.lampstand.command({ type: 'stream.start', payload: { record: true } }),
  );
  await expect.poll(async () => (await status())?.state, { timeout: 15_000 }).toBe('live');
  // The encoder dies (as when a connection drops): Lampstand starts it again by itself, and
  // the new one gets a fresh stream from a keyframe (it used to get leftovers and quit).
  execFileSync('pkill', ['-f', `ffmpeg.*pipe:0.*${dir.split('/').pop() ?? ''}`]);
  await expect.poll(async () => (await status())?.restarts, { timeout: 10_000 }).toBe(1);
  await expect.poll(async () => (await status())?.state, { timeout: 20_000 }).toBe('live');
  await control.waitForTimeout(2_000);
  expect((await status())?.restarts).toBe(1);
  expect((await status())?.recordingPath).toContain('part 2');
  await control.evaluate(() =>
    window.lampstand.command({ type: 'stream.stop', payload: { record: true } }),
  );
  await expect.poll(async () => (await status())?.state).toBe('idle');
});

test('the standard (CPU) pipeline still records when an ffmpeg encoder is chosen', async () => {
  const patchStream = (patch: object) =>
    control.evaluate(async (p) => {
      const r = await window.lampstand.query('settings.get');
      if (r.ok)
        await window.lampstand.command({
          type: 'settings.update',
          payload: {
            patch: {
              stream: { ...r.value.stream, ...p, quality: { ...r.value.stream.quality, ...p } },
            },
          },
        });
    }, patch);
  const status = () =>
    control.evaluate(async () => {
      const r = await window.lampstand.query('stream.status');
      return r.ok ? r.value : null;
    });
  await patchStream({ encoder: 'libx264' });
  await control.evaluate(() =>
    window.lampstand.command({ type: 'stream.start', payload: { record: true } }),
  );
  await expect.poll(async () => (await status())?.state, { timeout: 15_000 }).toBe('live');
  expect((await status())?.pipeline).toBe('cpu');
  await control.waitForTimeout(2_000);
  await control.evaluate(() =>
    window.lampstand.command({ type: 'stream.stop', payload: { record: true } }),
  );
  await expect.poll(async () => (await status())?.state).toBe('idle');
  await patchStream({ encoder: 'auto' });
});
