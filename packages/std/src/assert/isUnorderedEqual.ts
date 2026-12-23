import createValueCounter from '../array/valueCounter';
import size from '../object/size';

/**
 * Checks deeply if the given two arrays with different orders are equivalent.
 *
 * @param {unknown[]} arr1 The first array to compare.
 * @param {unknown[]} arr2 The second array to compare.
 * @returns {boolean} True if equivalent, false otherwise.
 *
 * @example
 * isUnorderedEqual([1, 3, 2], [2, 1, 3]) //=> true
 * isUnorderedEqual([1, 3, 2], [2, 1, 5]) //=> false
 */
export default function isUnorderedEqual(
  arr1: unknown[],
  arr2: unknown[],
): boolean {
  if (arr1.length !== arr2.length) {
    return false;
  }

  // Handle sparse arrays: check if they have the same number of keys (non-holes)
  if (Object.keys(arr1).length !== Object.keys(arr2).length) {
    return false;
  }

  // Equal arrays use up each other's values exactly. Holes are left out: they
  // were matched by count above, and a hole is not equal to `undefined`.
  const remaining = createValueCounter();

  for (const key of Object.keys(arr2)) {
    remaining.add(arr2[key as unknown as number]);
  }

  return Object.keys(arr1).every((key) =>
    remaining.take(arr1[key as unknown as number]),
  );
}
