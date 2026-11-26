import type { z } from 'zod';

/**
 * What can be kept of a saved value that doesn't fully match its schema: a bad field takes the
 * value it would have without a save (`fallback`, e.g. the store's defaults) or its schema
 * default, a bad entry of a list or map is dropped, and the rest is kept. So one damaged value
 * (an item from an older version, a number out of range) costs that value, never the whole
 * studio. Returns undefined when nothing usable is left.
 */
export function salvage(schema: z.ZodType, value: unknown, fallback?: unknown): unknown {
  const whole = schema.safeParse(value);
  if (whole.success) return whole.data;
  const def = (schema as unknown as { def: SchemaDef }).def;

  switch (def.type) {
    case 'prefault':
    case 'default':
    case 'optional':
    case 'nullable':
      return def.innerType ? salvage(def.innerType, value, fallback) : undefined;
    case 'object': {
      if (!isRecord(value) || !def.shape) return undefined;
      const kept: Record<string, unknown> = {};
      const fb = isRecord(fallback) ? fallback : {};
      for (const [key, field] of Object.entries(def.shape)) {
        const v = salvage(field, value[key], fb[key]);
        if (v !== undefined) kept[key] = v;
        else if (fb[key] !== undefined) kept[key] = fb[key];
      }
      // Fields that were dropped now take their defaults (or the object can't be used).
      const again = schema.safeParse(kept);
      return again.success ? again.data : undefined;
    }
    case 'record': {
      if (!isRecord(value) || !def.valueType) return undefined;
      const valueType = def.valueType;
      const kept = Object.fromEntries(
        Object.entries(value)
          .map(([k, v]) => [k, salvage(valueType, v)] as const)
          .filter(([, v]) => v !== undefined),
      );
      const again = schema.safeParse(kept);
      return again.success ? again.data : undefined;
    }
    case 'array': {
      if (!Array.isArray(value) || !def.element) return undefined;
      const element = def.element;
      const kept = value.map((v) => salvage(element, v)).filter((v) => v !== undefined);
      const again = schema.safeParse(kept);
      if (again.success) return again.data;
      // Too many left (a max): keep the first ones that fit.
      for (let n = kept.length - 1; n > 0; n--) {
        const fewer = schema.safeParse(kept.slice(0, n));
        if (fewer.success) return fewer.data;
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

interface SchemaDef {
  type: string;
  innerType?: z.ZodType;
  shape?: Record<string, z.ZodType>;
  valueType?: z.ZodType;
  element?: z.ZodType;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
