/** A copy of a record without one key (the same record when it hasn't that key). */
export function withoutKey<V>(r: Readonly<Record<string, V>>, key: string): Record<string, V> {
  if (!(key in r)) return r;
  return Object.fromEntries(Object.entries(r).filter(([k]) => k !== key));
}
