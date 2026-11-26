type SinkContext = AudioContext & { setSinkId?: (id: string) => Promise<void> };

/** A short, gentle two-note chime on an output device, to check where monitoring goes. */
export async function playTestTone(deviceId: string): Promise<void> {
  const ctx: SinkContext = new AudioContext();
  try {
    if (deviceId !== 'default' && ctx.setSinkId) await ctx.setSinkId(deviceId);
    const t0 = ctx.currentTime + 0.05;
    for (const [i, freq] of [660, 880].entries()) {
      const start = t0 + i * 0.35;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.65);
    }
    await new Promise((r) => setTimeout(r, 1200));
  } finally {
    await ctx.close();
  }
}
