import unique from './unique';
import createValueCounter from './valueCounter';

/**
 * Creates an array of unique values that are included in all given arrays.
 *
 * @param {T[][]} arr The arrays to intersect.
 * @param {Function} by The iteratee invoked per element.
 * @returns {T[]} A new array of intersecting values.
 *
 * @example
 * intersection([[1, 2, 3], [2, 3, 4]]) //=> [2, 3]
 * intersection([[2.1, 1.2], [2.3, 3.4]], Math.floor) //=> [2.1]
 */
export default function intersection<T>(
  arr: T[][],
  by?: (val: T) => unknown,
): T[] {
  if (!Array.isArray(arr) || arr.length === 0) {
    return [];
  }

  const collections = arr.filter((a) => Array.isArray(a));
  if (collections.length === 0) {
    return [];
  }

  const byFlag = typeof by === 'function';
  const [first, ...rest] = collections;

  const others = rest.map((collection) => {
    const values = createValueCounter();

    for (const item of collection) {
      values.add(byFlag ? by(item) : item);
    }

    return values;
  });

  const result = first.filter((val) => {
    const key = byFlag ? by(val) : val;
    return others.every((values) => values.has(key));
  });

  return unique(result);
}
