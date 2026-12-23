/**
 * Creates an array of ungrouped elements, the first of which contains the first elements of each group,
 * the second of which contains the second elements of each group, and so on.
 *
 * @param {(T | undefined)[][]} zipped The zipped array to unzip.
 * @returns {(T | undefined)[][]} A new array of arrays.
 *
 * @example
 * unzip([[1, 'a'], [2, 'b']]) //=> [[1, 2], ['a', 'b']]
 */
export default function unzip<T>(
  zipped: (T | undefined)[][] = [],
): (T | undefined)[][] {
  if (zipped.length === 0) {
    return [];
  }

  const maxLen = zipped.reduce((len, a) => Math.max(len, a.length), 0);
  const result: (T | undefined)[][] = [];

  for (let i = 0; i < maxLen; i++) {
    result.push(zipped.map((group) => group[i]));
  }

  return result;
}
