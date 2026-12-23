import isUnsafeKey from '../object/isUnsafeKey';
import isFunction from '../types/isFunction';

/**
 * Creates an object composed of keys generated from the results of running each element of collection through iteratee.
 *
 * Keys of `__proto__`, `constructor` and `prototype` are refused and their
 * elements left uncounted, as writing one would reach the prototype of the
 * result.
 *
 * @param {T[]} arr The source array.
 * @param {Function|string} by The iteratee to transform keys.
 * @returns {Record<string, number>} The composed aggregate object.
 *
 * @example
 * countBy([6.1, 4.2, 6.3], Math.floor) //=> { '4': 1, '6': 2 }
 */
export default function countBy<T>(
  arr: T[],
  by: ((val: T, index: number, arr: T[]) => string) | string,
): Record<string, number> {
  return arr.reduce((acc: Record<string, number>, cur, index, array) => {
    const k = String(
      isFunction(by) ? by(cur, index, array) : cur[by as keyof T],
    );
    if (isUnsafeKey(k)) {
      return acc;
    }

    // Own keys only: `toString` would otherwise count from the inherited method.
    acc[k] = (Object.hasOwn(acc, k) ? acc[k] : 0) + 1;
    return acc;
  }, {});
}
