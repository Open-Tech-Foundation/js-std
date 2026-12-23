import validatePickSize from './validatePickSize';

function* permutations<T>(items: T[], size: number): Generator<T[]> {
  if (size > items.length) {
    return;
  }

  // `next[depth]` is the position to try next at that depth, and `picks` holds
  // the positions chosen above it.
  const next = [0];
  const picks: number[] = [];
  const used = new Array<boolean>(items.length).fill(false);

  while (next.length > 0) {
    if (picks.length === size) {
      yield picks.map((pick) => items[pick]);
    }

    const depth = next.length - 1;
    let i = picks.length === size ? items.length : next[depth];

    while (i < items.length && used[i]) {
      i++;
    }

    if (i < items.length) {
      next[depth] = i + 1;
      used[i] = true;
      picks.push(i);
      next.push(0);
      continue;
    }

    next.pop();
    const last = picks.pop();

    if (last !== undefined) {
      used[last] = false;
    }
  }
}

/**
 * Returns a Generator over every way to arrange `size` of the items.
 *
 * Items are told apart by position, so a repeated value gives repeated
 * arrangements. They are produced one at a time, because their number grows
 * very fast: 13 items have over six billion.
 *
 * @param {Iterable<T>} iterable The items to arrange.
 * @param {number} [size] How many to use each time. Defaults to all of them.
 * @returns {Generator<T[]>} A new generator of permutations.
 * @throws {RangeError} If `size` is not a non-negative integer.
 *
 * @example
 * [...permutationsIter(['a', 'b', 'c'], 2)]
 * //=> [['a', 'b'], ['a', 'c'], ['b', 'a'], ['b', 'c'], ['c', 'a'], ['c', 'b']]
 */
export default function permutationsIter<T>(
  iterable: Iterable<T>,
  size?: number,
): Generator<T[]> {
  if (size !== undefined) {
    validatePickSize(size);
  }

  const items = [...iterable];

  return permutations(items, size ?? items.length);
}
