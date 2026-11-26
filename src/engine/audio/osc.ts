/**
 * OSC (Open Sound Control) messages as UDP datagrams: what digital sound desks speak on the
 * network. Ported from Lampstand (`packages/core/src/surfaces.ts`), where it's in service.
 */

/** An OSC argument: an integer, a float, a string, or none. */
export type OscArg =
  | { type: 'none' }
  | { type: 'i'; value: number }
  | { type: 'f'; value: number }
  | { type: 's'; value: string };

export type OscValue = number | string;
export interface OscMessage {
  address: string;
  args: OscValue[];
}

const pad4 = (n: number): number => (n + 3) & ~3;

function oscString(s: string): Uint8Array {
  const bytes = new TextEncoder().encode(s);
  const out = new Uint8Array(pad4(bytes.length + 1));
  out.set(bytes);
  return out;
}

/** An OSC message as a UDP datagram (int32 `i`, float32 `f` and string `s` arguments). */
export function encodeOsc(address: string, args: OscArg[] = []): Uint8Array {
  const typed = args.filter((a) => a.type !== 'none');
  const parts: Uint8Array[] = [
    oscString(address),
    oscString(`,${typed.map((a) => a.type).join('')}`),
  ];
  for (const a of typed) {
    if (a.type === 's') {
      parts.push(oscString(a.value));
      continue;
    }
    const b = new Uint8Array(4);
    const view = new DataView(b.buffer);
    if (a.type === 'i') view.setInt32(0, a.value);
    else view.setFloat32(0, a.value);
    parts.push(b);
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function readString(view: DataView, at: number): [string, number] {
  let end = at;
  while (end < view.byteLength && view.getUint8(end) !== 0) end += 1;
  if (end >= view.byteLength) throw new Error('unterminated OSC string');
  const s = new TextDecoder().decode(new Uint8Array(view.buffer, view.byteOffset + at, end - at));
  return [s, pad4(end + 1)];
}

/**
 * The messages in an OSC datagram (bundles are opened, their timing ignored: everything is
 * acted on as it arrives). Malformed packets give nothing rather than throwing.
 */
export function decodeOsc(data: Uint8Array): OscMessage[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  try {
    return decodeAt(view, 0, view.byteLength, 0);
  } catch {
    return [];
  }
}

function decodeAt(view: DataView, start: number, end: number, depth: number): OscMessage[] {
  const sub = new DataView(view.buffer, view.byteOffset + start, end - start);
  const [head, after] = readString(sub, 0);
  if (head === '#bundle') {
    if (depth > 4) return [];
    const out: OscMessage[] = [];
    let at = after + 8; // the time tag
    while (at + 4 <= sub.byteLength) {
      const size = sub.getInt32(at);
      at += 4;
      if (size <= 0 || at + size > sub.byteLength) break;
      out.push(...decodeAt(view, start + at, start + at + size, depth + 1));
      at += size;
    }
    return out;
  }
  if (!head.startsWith('/')) return [];
  if (after >= sub.byteLength) return [{ address: head, args: [] }];
  const [tags, first] = readString(sub, after);
  if (!tags.startsWith(',')) return [{ address: head, args: [] }];
  const args: OscValue[] = [];
  let at = first;
  for (const t of tags.slice(1)) {
    if (t === 'i') {
      args.push(sub.getInt32(at));
      at += 4;
    } else if (t === 'f') {
      args.push(sub.getFloat32(at));
      at += 4;
    } else if (t === 's') {
      const [s, next] = readString(sub, at);
      args.push(s);
      at = next;
    } else if (t === 'T') args.push(1);
    else if (t === 'F') args.push(0);
    else if (t === 'd') {
      args.push(sub.getFloat64(at));
      at += 8;
    } else if (t === 'h') {
      args.push(Number(sub.getBigInt64(at)));
      at += 8;
    } else break; // a type we can't size: stop here, keep what we have
  }
  return [{ address: head, args }];
}
