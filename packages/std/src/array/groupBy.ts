import isUnsafeKey from '../object/isUnsafeKey';
import isFunction from '../types/isFunction';

/**
 * Creates an object composed of keys generated from the results of running each element of collection through iteratee.
 *
 * Keys of `__proto__`, `constructor` and `prototype` are refused and their
 * elements dropped, as writing one would reach the prototype of the result.
 *
 * @param {T[]} arr The source array.
 * @param {Function|string} key The iteratee to transform keys.
 * @returns {Record<string, T[]>} The composed aggregate object.
 *
 * @example
 * groupBy([6.1, 4.2, 6.3], Math.floor) //=> { '4': [4.2], '6': [6.1, 6.3] }
 */
export default function groupBy<T>(
  arr: T[],
  key: ((val: T, index: number, arr: T[]) => string) | string,
): Record<string, T[]> {
  return arr.reduce((acc: Record<string, T[]>, obj, index, array) => {
    const k = String(
      isFunction(key) ? key(obj, index, array) : obj[key as keyof T],
    );
    if (isUnsafeKey(k)) {
      return acc;
    }

    // Own keys only: `toString` would otherwise find the inherited method.
    if (!Object.hasOwn(acc, k)) {
      acc[k] = [];
    }
    acc[k].push(obj);
    return acc;
  }, {});
}
