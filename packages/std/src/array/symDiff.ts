import isFunction from '../types/isFunction';
import unique from './unique';
import createValueCounter from './valueCounter';

/**
 * Returns a new array containing elements which are in either this or other, but not in both.
 *
 * @param {unknown[][]} collections The arrays to compare.
 * @param {Function} by The iteratee invoked per element.
 * @returns {unknown[]} A new array of symmetrical difference values.
 *
 * @example
 * const evens = [2, 4, 6, 8];
 * const squares = [1, 4, 9];
 * symDiff([evens, squares]); //=> [2, 6, 8, 1, 9]
 */
export default function symDiff(
  collections: unknown[][] = [],
  by?: (val: unknown) => unknown,
): unknown[] {
  if (collections.length === 0) {
    return [];
  }

  if (collections.length === 1) {
    return unique(collections[0], by);
  }

  const byFlag = isFunction(by);

  const out = collections.reduce((acc, cur) => {
    const inAcc = createValueCounter();
    const inCur = createValueCounter();

    for (const val of acc) {
      inAcc.add(byFlag ? by(val) : val);
    }
    for (const val of cur) {
      inCur.add(byFlag ? by(val) : val);
    }

    return [...acc, ...cur].filter((val) => {
      const key = byFlag ? by(val) : val;
      return !(inAcc.has(key) && inCur.has(key));
    });
  });

  return unique(out, by);
}
