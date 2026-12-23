import LruCache from '../cache/LruCache';

/** Options for {@link naturalCompare}. */
export interface NaturalCompareOptions {
  /** The locale whose alphabet orders the text. Defaults to `'en'`. */
  locale?: string;
}

const COLLATORS = new LruCache<string, Intl.Collator>(100);

function collatorFor(locale: string): Intl.Collator {
  let collator = COLLATORS.get(locale);

  if (!collator) {
    collator = new Intl.Collator(locale, { numeric: true });
    COLLATORS.set(locale, collator);
  }

  return collator;
}

/**
 * Compares two strings the way a person would order them, so `file2` comes
 * before `file10`.
 *
 * Each run of digits is compared as a whole number, however long it is. A `-`
 * or a `.` is read as punctuation, not as part of a number. Pass it straight to
 * `sort`.
 *
 * @param {string} a The first string.
 * @param {string} b The second string.
 * @param {NaturalCompareOptions} [options] The options.
 * @param {string} [options.locale='en'] The locale whose alphabet orders the text.
 * @returns {-1 | 0 | 1} Negative when `a` comes first, positive when `b` does.
 * @throws {Error} If the runtime does not provide `Intl.Collator`.
 *
 * @example
 * ['file10', 'file2', 'file1'].sort((a, b) => naturalCompare(a, b))
 * //=> ['file1', 'file2', 'file10']
 */
export default function naturalCompare(
  a: string,
  b: string,
  options: NaturalCompareOptions = {},
): -1 | 0 | 1 {
  if (typeof globalThis.Intl?.Collator !== 'function') {
    throw new Error('Intl.Collator is not supported in this environment.');
  }

  const result = collatorFor(options.locale ?? 'en').compare(a, b);

  return result < 0 ? -1 : result > 0 ? 1 : 0;
}
