function* product(lists: unknown[][]): Generator<unknown[]> {
  if (lists.some((list) => list.length === 0)) {
    return;
  }

  const picks = new Array<number>(lists.length).fill(0);

  while (true) {
    yield picks.map((pick, i) => lists[i][pick]);

    // Count up like an odometer, with the last list turning fastest.
    let i = lists.length - 1;

    while (i >= 0 && picks[i] === lists[i].length - 1) {
      picks[i] = 0;
      i--;
    }

    if (i < 0) {
      return;
    }

    picks[i]++;
  }
}

/**
 * Returns a Generator over every way to take one item from each iterable: their
 * Cartesian product.
 *
 * It replaces a nest of `for` loops, with the last iterable turning fastest.
 * The rows are produced one at a time; the sources are read into memory first,
 * so they must be finite. If any of them is empty there are no rows.
 *
 * @param {...Iterable} iterables The source iterables.
 * @returns {Generator<Array>} A new generator of rows.
 *
 * @example
 * [...cartesianIter(['S', 'M'], ['red', 'blue'])]
 * //=> [['S', 'red'], ['S', 'blue'], ['M', 'red'], ['M', 'blue']]
 */
export default function cartesianIter<T extends unknown[]>(
  ...iterables: { [K in keyof T]: Iterable<T[K]> }
): Generator<T> {
  const lists = iterables.map((iterable) => [
    ...(iterable as Iterable<unknown>),
  ]);

  return product(lists) as Generator<T>;
}
