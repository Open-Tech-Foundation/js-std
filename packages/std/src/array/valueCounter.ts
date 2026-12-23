import isEqual from '../assert/isEqual';

/** Stands in for `-0`, which a `Map` cannot tell apart from `0`. */
const NEGATIVE_ZERO = Symbol('-0');

const MAX_SKETCH_DEPTH = 3;
const MAX_SKETCH_ITEMS = 16;
const MAX_SKETCH_STRING = 64;

/**
 * A cheap summary of a value: two values that are `isEqual` always have the
 * same sketch, so only values sharing one need the full comparison.
 *
 * It is bounded in depth, breadth and string length, which is why it narrows
 * the search rather than deciding it.
 */
function sketch(value: unknown, depth = 0): string {
  if (typeof value === 'string') {
    return `s${value.length}:${JSON.stringify(value.slice(0, MAX_SKETCH_STRING))}`;
  }

  if (typeof value === 'function') {
    return 'function';
  }

  if (value === null || typeof value !== 'object') {
    return `${typeof value}:${String(value)}`;
  }

  if (depth < MAX_SKETCH_DEPTH) {
    if (Array.isArray(value)) {
      const items = value
        .slice(0, MAX_SKETCH_ITEMS)
        .map((item) => sketch(item, depth + 1));
      return `[${value.length}|${items.join()}]`;
    }

    // By tag, which `isEqual` compares first, so equal objects always agree.
    if (Object.prototype.toString.call(value) === '[object Object]') {
      const keys = Object.keys(value).sort();
      const items = keys
        .slice(0, MAX_SKETCH_ITEMS)
        .map(
          (key) =>
            `${JSON.stringify(key)}${sketch((value as Record<string, unknown>)[key], depth + 1)}`,
        );
      return `{${keys.length}|${items.join()}}`;
    }
  }

  return Object.prototype.toString.call(value);
}

/** Counts occurrences of values, comparing them the way `isEqual` does. */
export interface ValueCounter {
  /** Records one occurrence and reports whether it was the first. */
  add: (value: unknown) => boolean;
  has: (value: unknown) => boolean;
  /** Removes one occurrence, reporting whether there was one to remove. */
  take: (value: unknown) => boolean;
}

/**
 * Creates a counter of values compared with `isEqual`.
 *
 * Primitives and functions go through a `Map`. Objects are bucketed by a
 * sketch of their contents, so looking one up compares it against the few that
 * resemble it rather than against every object held — comparing against all of
 * them made a few thousand objects take minutes.
 */
export default function createValueCounter(): ValueCounter {
  const primitives = new Map<unknown, number>();
  const buckets = new Map<string, { value: unknown; count: number }[]>();

  const toKey = (value: unknown) =>
    Object.is(value, -0) ? NEGATIVE_ZERO : value;
  const isObject = (value: unknown) =>
    value !== null && typeof value === 'object';
  const find = (value: unknown, id: string) =>
    buckets.get(id)?.find((entry) => isEqual(value, entry.value));

  return {
    add(value) {
      if (!isObject(value)) {
        const key = toKey(value);
        const count = primitives.get(key) ?? 0;
        primitives.set(key, count + 1);
        return count === 0;
      }

      const id = sketch(value);
      const entry = find(value, id);

      if (entry) {
        entry.count++;
        return entry.count === 1;
      }

      const bucket = buckets.get(id);

      if (bucket) {
        bucket.push({ value, count: 1 });
      } else {
        buckets.set(id, [{ value, count: 1 }]);
      }

      return true;
    },

    has(value) {
      return isObject(value)
        ? (find(value, sketch(value))?.count ?? 0) > 0
        : (primitives.get(toKey(value)) ?? 0) > 0;
    },

    take(value) {
      if (!isObject(value)) {
        const key = toKey(value);
        const count = primitives.get(key) ?? 0;

        if (count === 0) {
          return false;
        }

        primitives.set(key, count - 1);
        return true;
      }

      const entry = find(value, sketch(value));

      if (!entry || entry.count === 0) {
        return false;
      }

      entry.count--;
      return true;
    },
  };
}
