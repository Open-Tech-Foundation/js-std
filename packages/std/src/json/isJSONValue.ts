import type { JsonValue } from './JsonValue';

/**
 * Checks whether `val` is a valid JSON value — the values `JSON.stringify`
 * can represent without loss: `string`, finite `number`, `boolean`, `null`,
 * arrays of JSON values, and plain objects with JSON values.
 *
 * `NaN`, `Infinity`, `-Infinity`, `bigint`, `undefined`, `function`, `symbol`,
 * `Date`, `Map`, `Set`, etc. are not JSON values. `Date` stringifies via
 * `toJSON` but is not itself a `JsonValue`. Cyclic values return `false`
 * rather than throwing; shared (diamond) references are allowed.
 *
 * @example
 * isJSONValue({a:1}) //=> true
 * isJSONValue([1, "a", null]) //=> true
 * isJSONValue(BigInt(1)) //=> false
 * isJSONValue(NaN) //=> false
 * isJSONValue({a: undefined}) //=> false
 */
export default function isJSONValue(val: unknown): val is JsonValue {
  // Walked with an explicit stack, so input nested past the call stack still
  // gets an answer. `open` holds the containers being walked, which is what a
  // cycle comes back to; `done` keeps a shared value from being walked again
  // for every reference to it.
  const open = new Set<object>();
  const done = new Set<object>();
  const stack: { value: unknown; leave: boolean }[] = [
    { value: val, leave: false },
  ];

  for (let frame = stack.pop(); frame !== undefined; frame = stack.pop()) {
    const { value, leave } = frame;

    if (leave) {
      open.delete(value as object);
      done.add(value as object);
      continue;
    }

    if (value === null) continue;

    const type = typeof value;

    if (type === 'string' || type === 'boolean') continue;

    if (type === 'number') {
      if (!Number.isFinite(value as number)) return false;
      continue;
    }

    if (type !== 'object') return false;

    const obj = value as object;

    if (open.has(obj)) return false;
    if (done.has(obj)) continue;

    open.add(obj);
    stack.push({ value: obj, leave: true });

    if (Array.isArray(obj)) {
      for (const item of obj) {
        stack.push({ value: item, leave: false });
      }
      continue;
    }

    const proto = Object.getPrototypeOf(obj);

    if (proto !== Object.prototype && proto !== null) return false;
    if (Object.getOwnPropertySymbols(obj).length > 0) return false;

    for (const key of Object.keys(obj)) {
      stack.push({
        value: (obj as Record<string, unknown>)[key],
        leave: false,
      });
    }
  }

  return true;
}
