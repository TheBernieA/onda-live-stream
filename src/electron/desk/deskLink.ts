import { createSocket, type Socket } from 'node:dgram';
import {
  deskAddress,
  deskProcessing,
  deskReadAddresses,
  deskWrites,
} from '../../engine/audio/desk';
import type { DeskProfile } from '../../engine/audio/deskSchema';
import { decodeOsc, encodeOsc, type OscValue } from '../../engine/audio/osc';
import type { FitNote } from '../../engine/audio/processing';
import type { Processing } from '../../engine/audio/processingSchema';
import type { Logger } from '../../engine/logger';

/** Where the desk is, and its profile (sent by the page with each request, checked by ipc.ts). */
export interface DeskTarget {
  profile: DeskProfile;
  host: string;
  /** 0: the profile's own port. */
  port: number;
}

/** A desk request that couldn't be done, with what to tell the creator. */
export class DeskError extends Error {}

/** How long to wait for the desk's answers. */
const ANSWER_MS = 1500;
/** Writes go in small bursts with a pause between, so a desk's input buffer never overflows. */
const BURST = 16;
const BURST_GAP_MS = 6;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * The link to a sound desk over its network control protocol (OSC over UDP), driven entirely by
 * the desk's profile: it asks for a channel's values and reads them, and sends the messages that
 * set them. One request at a time, so answers never mix. Nothing is sent until the operator reads
 * or sends something (no polling).
 */
export class DeskLink {
  private socket: Socket | null = null;
  /** Answers being waited for: address → first argument. */
  private waiting: { want: Set<string>; got: Map<string, OscValue>; done: () => void } | null =
    null;
  private queue: Promise<unknown> = Promise.resolve();
  private lastError: string | null = null;

  constructor(private readonly log: Logger) {}

  private open(): Socket {
    if (this.socket) return this.socket;
    const socket = createSocket('udp4');
    socket.on('message', (data) => {
      const w = this.waiting;
      if (!w) return;
      for (const m of decodeOsc(new Uint8Array(data))) {
        if (!w.want.has(m.address) || w.got.has(m.address)) continue;
        w.got.set(m.address, m.args[0] ?? '');
        if (w.got.size >= w.want.size) w.done();
      }
    });
    socket.on('error', (err) => {
      this.lastError = err.message;
      this.log.warn('desk socket error', { error: err.message });
    });
    socket.bind(0);
    this.socket = socket;
    return socket;
  }

  /** Run one request at a time (answers from two would mix). */
  private serial<T>(job: () => Promise<T>): Promise<T> {
    const next = this.queue.then(job, job);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private send(
    host: string,
    port: number,
    address: string,
    args: Parameters<typeof encodeOsc>[1] = [],
  ): void {
    this.open().send(encodeOsc(address, args), port, host);
  }

  /** Ask for these addresses' values; resolves with what came back in time. */
  private ask(host: string, port: number, addresses: string[]): Promise<Map<string, OscValue>> {
    return new Promise((resolve) => {
      const got = new Map<string, OscValue>();
      let timer: ReturnType<typeof setTimeout> | null = null;
      const done = (): void => {
        if (timer) clearTimeout(timer);
        this.waiting = null;
        resolve(got);
      };
      this.waiting = { want: new Set(addresses), got, done };
      timer = setTimeout(done, ANSWER_MS);
      void (async () => {
        for (let i = 0; i < addresses.length; i += BURST) {
          for (const a of addresses.slice(i, i + BURST)) this.send(host, port, a);
          await sleep(BURST_GAP_MS);
        }
      })();
    });
  }

  /** Is the desk answering? (Any reply to its profile's probe counts.) */
  status(t: DeskTarget): Promise<{ answering: boolean; error: string | null }> {
    return this.serial(async () => {
      const port = t.port || t.profile.port;
      this.lastError = null;
      const got = await this.ask(t.host, port, [t.profile.probe]);
      return { answering: got.size > 0, error: got.size > 0 ? null : this.lastError };
    });
  }

  /** A channel's processing and name, from the desk. */
  read(t: DeskTarget, channel: number): Promise<{ name: string | null; processing: Processing }> {
    return this.serial(async () => {
      const { profile, host } = t;
      const port = t.port || profile.port;
      if (channel > profile.channels)
        throw new DeskError(`This desk has ${profile.channels} channels.`);
      const values = await this.ask(host, port, deskReadAddresses(profile, channel));
      const read = deskProcessing(profile, channel, values);
      if (!read)
        throw new DeskError(
          'The desk didn’t answer. Check its address, that it’s on the same network, and the desk type.',
        );
      return read;
    });
  }

  /**
   * Put processing on a desk channel. What the channel had is read first and returned, so it can
   * be put back (undo); the notes say what had to change to fit the desk.
   */
  async write(
    t: DeskTarget,
    channel: number,
    processing: Processing,
  ): Promise<{ notes: FitNote[]; previous: Processing | null }> {
    const previous = await this.read(t, channel)
      .then((r) => r.processing)
      .catch(() => null);
    return this.serial(async () => {
      const { profile, host } = t;
      const port = t.port || profile.port;
      const { messages, notes } = deskWrites(profile, channel, processing);
      for (let i = 0; i < messages.length; i += BURST) {
        for (const m of messages.slice(i, i + BURST)) this.send(host, port, m.address, m.args);
        await sleep(BURST_GAP_MS);
      }
      this.log.info('desk channel set', {
        channel,
        messages: messages.length,
        notes: notes.length,
      });
      return { notes, previous };
    });
  }

  /** The desk's channel names (null where it has none, or didn't say). */
  channels(t: DeskTarget): Promise<{ channel: number; name: string | null }[]> {
    return this.serial(async () => {
      const { profile, host } = t;
      const port = t.port || profile.port;
      const template = profile.channelName;
      const numbers = Array.from({ length: profile.channels }, (_, i) => i + 1);
      if (!template) return numbers.map((channel) => ({ channel, name: null }));
      const values = await this.ask(
        host,
        port,
        numbers.map((n) => deskAddress(profile, template, n)),
      );
      return numbers.map((channel) => {
        const v = values.get(deskAddress(profile, template, channel));
        return { channel, name: typeof v === 'string' && v.trim() ? v.trim() : null };
      });
    });
  }

  close(): void {
    this.waiting?.done();
    this.socket?.close();
    this.socket = null;
  }
}
