import validatePickSize from './validatePickSize';

function* combinations<T>(items: T[], size: number): Generator<T[]> {
  if (size > items.length) {
    return;
  }

  const picks = Array.from({ length: size }, (_, i) => i);

  while (true) {
    yield picks.map((pick) => items[pick]);

    // Advance the last pick that still has room, and restart those after it.
    let i = size - 1;

    while (i >= 0 && picks[i] === items.length - size + i) {
      i--;
    }

    if (i < 0) {
      return;
    }

    picks[i]++;

    for (let j = i + 1; j < size; j++) {
      picks[j] = picks[j - 1] + 1;
    }
  }
}

/**
 * Returns a Generator over every way to choose `size` items, ignoring order.
 *
 * Items keep their order and are told apart by position, so a repeated value
 * gives repeated combinations. They are produced one at a time, because their
 * number grows very fast: 30 items taken 15 at a time is 155 million.
 *
 * @param {Iterable<T>} iterable The items to choose from.
 * @param {number} size How many to choose.
 * @returns {Generator<T[]>} A new generator of combinations.
 * @throws {RangeError} If `size` is not a non-negative integer.
 *
 * @example
 * [...combinationsIter(['a', 'b', 'c'], 2)]
 * //=> [['a', 'b'], ['a', 'c'], ['b', 'c']]
 */
export default function combinationsIter<T>(
  iterable: Iterable<T>,
  size: number,
): Generator<T[]> {
  validatePickSize(size);

  return combinations([...iterable], size);
}
