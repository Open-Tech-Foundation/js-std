const PATTERN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*([a-z]*)$/i;

const FACTORS = new Map<string, number>([
  ['', 1],
  ['b', 1],
  ...['k', 'm', 'g', 't', 'p', 'e', 'z', 'y'].flatMap(
    (prefix, i): [string, number][] => [
      [`${prefix}b`, 1000 ** (i + 1)],
      [`${prefix}ib`, 1024 ** (i + 1)],
    ],
  ),
]);

/**
 * Parses a human-readable size into a number of bytes, the reverse of
 * `formatBytes`.
 *
 * `KB`, `MB` and the rest are powers of 1000, and `KiB`, `MiB` and the rest are
 * powers of 1024. Case and the space before the unit do not matter, and a
 * number on its own is bytes. The result is rounded to a whole byte.
 *
 * @param {string} str The size to parse.
 * @returns {number} The number of bytes.
 * @throws {TypeError} If `str` is not a size.
 *
 * @example
 * parseBytes('10 MB') //=> 10000000
 * parseBytes('1.5 KiB') //=> 1536
 * parseBytes('512') //=> 512
 */
export default function parseBytes(str: string): number {
  const match = typeof str === 'string' ? PATTERN.exec(str.trim()) : null;
  const factor = match ? FACTORS.get(match[2].toLowerCase()) : undefined;
  const bytes =
    match && factor !== undefined ? Number(match[1]) * factor : Number.NaN;

  if (!Number.isFinite(bytes)) {
    throw new TypeError(`Invalid byte size: ${String(str)}`);
  }

  // Adding zero turns the `-0` that rounding can leave into `0`.
  return Math.round(bytes) + 0;
}
