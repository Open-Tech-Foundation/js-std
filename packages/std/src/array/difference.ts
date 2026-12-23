import isFunction from '../types/isFunction';
import createValueCounter from './valueCounter';

/**
 * Creates an array with the values of the first array not included in the other arrays.
 *
 * @param {unknown[][]} collections The arrays to compare.
 * @param {Function} by The iteratee invoked per element.
 * @returns {unknown[]} A new array of filtered values.
 *
 * @example
 * difference([[1, 2], [2, 3]]) //=> [1]
 * difference([[1, "a"], [1, 2]]) //=> ['a']
 */
export default function difference(
  collections: unknown[][] = [],
  by?: (val: unknown) => unknown,
): unknown[] {
  if (collections.length === 0) {
    return [];
  }

  const first = collections[0] || [];
  if (collections.length === 1) {
    return [...first];
  }

  const others = collections.slice(1);
  const byFlag = isFunction(by);

  const excluded = createValueCounter();

  for (const other of others) {
    for (const val of other) {
      excluded.add(byFlag ? by(val) : val);
    }
  }

  return first.filter((val) => !excluded.has(byFlag ? by(val) : val));
}
