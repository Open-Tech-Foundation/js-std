import createValueCounter from './valueCounter';

/**
 * Creates the "have I had this one before?" test the `unique` family shares.
 *
 * Primitive keys go in a `Set`, so they are matched by identity — `NaN` equals
 * `NaN` and `-0` equals `0` — and cost nothing to look up. Object keys are
 * compared structurally with `isEqual`, so two separately built objects of the
 * same shape are one value.
 *
 * Splitting on the key rather than on whether an iteratee was given is what
 * keeps the answer the same either way: deriving a key must not change how two
 * keys are compared.
 *
 * @returns {Function} A predicate that is `true` the first time it is offered
 * a key and `false` for every repeat, recording each key as it goes.
 */
export default function createSeenSet(): (key: unknown) => boolean {
  const seen = createValueCounter();

  // `0` and `-0` count as one key here, as they do in a `Set`.
  return (key: unknown): boolean => seen.add(key === 0 ? 0 : key);
}
