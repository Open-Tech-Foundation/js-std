import isEqual from '../assert/isEqual';
import isArray from '../types/isArray';
import isPlainObject from '../types/isPlainObject';
import { checkDepth } from './maxDepth';

/** One difference found by {@link diffObject}. */
export type ObjectChange =
  | { type: 'add'; path: PropertyKey[]; to: unknown }
  | { type: 'remove'; path: PropertyKey[]; from: unknown }
  | { type: 'change'; path: PropertyKey[]; from: unknown; to: unknown };

type Container = Record<PropertyKey, unknown>;

function keysOf(value: Container): PropertyKey[] {
  const keys: PropertyKey[] = Object.keys(value);

  for (const symbol of Object.getOwnPropertySymbols(value)) {
    if (Object.prototype.propertyIsEnumerable.call(value, symbol)) {
      keys.push(symbol);
    }
  }

  return keys;
}

function walk(
  before: unknown,
  after: unknown,
  path: PropertyKey[],
  out: ObjectChange[],
  same: WeakMap<object, WeakSet<object>>,
): void {
  checkDepth(path.length, 'diffObject');

  if (Object.is(before, after)) {
    return;
  }

  const areArrays = isArray(before) && isArray(after);

  if (!areArrays && !(isPlainObject(before) && isPlainObject(after))) {
    if (!isEqual(before, after)) {
      out.push({ type: 'change', path, from: before, to: after });
    }
    return;
  }

  const a = before as unknown as Container;
  const b = after as unknown as Container;

  // A pair already found equal is not walked again for every reference to it.
  if (same.get(a)?.has(b)) {
    return;
  }

  const found = out.length;
  // An index is reported as a number, so `path` reads the way it is written.
  const segment = (key: PropertyKey): PropertyKey =>
    areArrays && typeof key === 'string' && /^\d+$/.test(key)
      ? Number(key)
      : key;

  for (const key of keysOf(a)) {
    const next = [...path, segment(key)];

    if (Object.hasOwn(b, key)) {
      walk(a[key], b[key], next, out, same);
    } else {
      out.push({ type: 'remove', path: next, from: a[key] });
    }
  }

  for (const key of keysOf(b)) {
    if (!Object.hasOwn(a, key)) {
      out.push({ type: 'add', path: [...path, segment(key)], to: b[key] });
    }
  }

  if (out.length > found) {
    return;
  }

  // Only trailing holes can leave two arrays unequal with no key to show for it.
  if (areArrays && before.length !== after.length) {
    out.push({ type: 'change', path, from: before, to: after });
    return;
  }

  const known = same.get(a);

  if (known) {
    known.add(b);
  } else {
    same.set(a, new WeakSet([b]));
  }
}

/**
 * Lists what changed between two values.
 *
 * Plain objects and arrays are walked, and everything else is compared as a
 * whole with `isEqual`, including a `Date`, a `Map` and a class instance. Arrays
 * are compared position by position, so inserting at the front reports every
 * item after it as changed.
 *
 * Each `path` is an array, which `get`, `set` and `unset` accept as it is. An
 * empty path is the value itself. The result is empty when nothing changed.
 *
 * @param {unknown} before The original value.
 * @param {unknown} after The new value.
 * @returns {ObjectChange[]} The changes.
 * @throws {RangeError} If the values are nested deeper than 512 levels.
 *
 * @example
 * diffObject({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 3 }, d: 4 })
 * //=> [
 * //  { type: 'change', path: ['b', 'c'], from: 2, to: 3 },
 * //  { type: 'add', path: ['d'], to: 4 },
 * // ]
 */
export default function diffObject(
  before: unknown,
  after: unknown,
): ObjectChange[] {
  const out: ObjectChange[] = [];

  walk(before, after, [], out, new WeakMap());

  return out;
}
