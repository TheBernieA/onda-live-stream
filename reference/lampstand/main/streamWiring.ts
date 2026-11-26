// Extracted from Lampstand (apps/desktop/src/main/app/appController.ts, ipc/queries.ts) on
// 2026-11-23: how the stream and NDI controllers are built and exposed to the UI.
// Reference only: not compiled. See ../README.md.

// ---------------- appController.ts: what every picture window (stream, NDI) is given, and the controllers
    const pictures = (mod: string): PictureSources => ({
      log: log.child(mod),
      windows: this.windows,
      getSettings: () => settings.get(),
      getLiveState: () => live.get(),
      logo: () => this.logo,
      standby: () => this.standby,
      wordsTheme: () => this.wordsTheme,
      kindThemes: () => this.outputThemes.stream,
      alternateThemes: () => this.outputThemes.alternate,
    });
    this.stream = new StreamController({
      ...pictures('stream'),
      secrets: this.secrets,
      updateSettings: (patch) => settings.update(patch),
      onStatus: (status) => this.windows.sendToControl(Channels.evStream, status),
      notice: (n) => this.notice(n),
    });
    // NDI feeds (Settings › NDI), with the NDI runtime from NDI Tools when it's installed.
    this.ndi = new NdiController({
      ...pictures('ndi'),
      onStatus: (status) => this.windows.sendToControl(Channels.evNdi, status),
    });
    this.ndi.settingsChanged();

// ---------------- appController.ts: stream commands (start, stop, lighter, benchmark, cover, retry, setKey)
    bus.register({
      type: 'stream.start',
      schema: z.object({ stream: z.boolean().optional(), record: z.boolean().optional() }),
      undoable: false,
      handle: async (p) => {
        await this.stream.start(p);
        return { result: null };
      },
    });
    bus.register({
      type: 'stream.stop',
      schema: z.object({ stream: z.boolean().optional(), record: z.boolean().optional() }),
      undoable: false,
      handle: async (p) => {
        await this.stream.stop(p);
        return { result: null };
      },
    });
    // The Live console in its own window (another display), or back in the main window.
    bus.register({
      type: 'liveConsole.open',
      schema: z.object({ open: z.boolean() }),
      undoable: false,
      handle: ({ open }) => {
        const l = settings.get().layout;
        this.windows.openLiveConsole(
          open,
          l.liveConsoleW
            ? {
                x: l.liveConsoleX,
                y: l.liveConsoleY,
                width: l.liveConsoleW,
                height: l.liveConsoleH,
              }
            : null,
        );
        this.windows.sendToControl(Channels.evLiveConsole, open);
        return { result: null };
      },
    });
    // The operator multi-view: every screen, the stream and each camera, in its own window.
    bus.register({
      type: 'multiview.open',
      schema: z.object({ open: z.boolean() }),
      undoable: false,
      handle: ({ open }) => {
        this.windows.openMultiview(open);
        return { result: null };
      },
    });
    // The computer can't keep up: switch the stream to Light now (it carries on).
    bus.register({
      type: 'stream.lighter',
      schema: z.object({}),
      undoable: false,
      handle: async () => {
        await this.stream.lighter();
        return { result: null };
      },
    });
    // "Check this computer": what streaming mode suits it (Auto then uses the answer).
    bus.register({
      type: 'stream.benchmark',
      schema: z.object({}),
      undoable: false,
      handle: async () => ({ result: await this.stream.benchmark() }),
    });
    // Cover the stream (and recording) with the cover picture, or uncover it.
    bus.register({
      type: 'stream.cover',
      schema: z.object({ on: z.boolean() }),
      undoable: false,
      handle: ({ on }) => {
        this.stream.cover(on);
        return { result: null };
      },
    });
    // Try failed destinations again.
    bus.register({
      type: 'stream.retry',
      schema: z.object({}),
      undoable: false,
      handle: async () => {
        await this.stream.retryDestinations();
        return { result: null };
      },
    });
    bus.register({
      type: 'stream.setKey',
      // Write-only: keys go into the encrypted store and never come back to a window.
      schema: z.object({
        destinationId: z.string().min(1).max(64),
        key: z.string().max(300).nullable(),
      }),
      undoable: false,
      handle: async ({ destinationId, key }) => {
        if (key === null || key.trim() === '') await this.secrets.delete(keyName(destinationId));
        else {
          const k = cleanStreamKey(key);
          if (!isStreamKey(k)) {
            // What it looked like (never its content), to see why a paste was refused.
            this.log.warn('stream key refused', {
              shape: pasteShape(key),
              cleanedLength: k.length,
            });
            throw new AppError(
              'invalid-key',
              k === '' && /[/:]/.test(key)
                ? 'That is the server address (“Stream URL”), not the key. Copy “Stream key” instead: it looks like abcd-efgh-ijkl-mnop-qrst.'
                : k === ''
                  ? 'Nothing usable was pasted. Copy “Stream key” again and paste it here.'
                  : 'That is too long to be a stream key. Copy only “Stream key”.',
            );
          }
          const kind = settings.get().stream.destinations.find((d) => d.id === destinationId)?.kind;
          if (kind && !plausibleKey(kind, k)) {
            this.log.warn('stream key refused', {
              kind,
              shape: pasteShape(key),
              cleanedLength: k.length,
            });
            if (kind === 'youtube')
              throw new AppError(
                'invalid-key',
                'That isn’t a YouTube stream key. In YouTube Studio › Go live › Stream, copy “Stream key” (like abcd-efgh-ijkl-mnop-qrst), not “Stream URL”.',
              );
            if (kind === 'facebook')
              throw new AppError(
                'invalid-key',
                'That is too short to be a Facebook stream key. Copy “Stream key” from Facebook’s Live setup.',
              );
          }
          await this.secrets.set(keyName(destinationId), k);
        }
        return { result: null };
      },
    });


// ---------------- queries.ts: stream queries, and camera/microphone permission ('devices.access')
    'stream.status': () => stream.getStatus(),
    'ndi.status': () => ndi.getStatus(),
    'stream.keys': async () => {
      const saved = await secrets.names();
      return Object.fromEntries(
        s.settings.get().stream.destinations.map((d) => [d.id, saved.has(keyName(d.id))]),
      );
    },
    'recording.chooseFolder': async () => {
      const folders = await openDialog({
        title: 'Recordings folder',
        properties: ['openDirectory', 'createDirectory'],
      });
      return { folder: folders.at(0) ?? null };
    },
    'recording.reveal': async ({ path }: QueryArgs<'recording.reveal'>) => {
      const folder = recordingsFolder(s.settings.get().stream.recording.folder);
      // Only a recording Lampstand made: the current one, or one in the recordings folder.
      if (path && (path === stream.getStatus().recordingPath || isWithin(folder, path))) {
        shell.showItemInFolder(path);
        return { done: true };
      }
      await mkdir(folder, { recursive: true });
      return { done: (await shell.openPath(folder)) === '' };
    },
    'devices.access': async ({ kind, action }) => {
      const mac = process.platform === 'darwin';
      if (!mac && process.platform !== 'win32') return { status: 'granted' };
      if (action === 'open')
        await shell.openExternal(
          mac
            ? `x-apple.systempreferences:com.apple.preference.security?Privacy_${kind === 'camera' ? 'Camera' : 'Microphone'}`
            : `ms-settings:privacy-${kind === 'camera' ? 'webcam' : 'microphone'}`,
        );
      if (action === 'ask' && mac) await systemPreferences.askForMediaAccess(kind);
      return { status: systemPreferences.getMediaAccessStatus(kind) };
    },

