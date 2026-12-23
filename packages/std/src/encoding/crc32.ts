import stringToBytes from './stringToBytes';

let table: Uint32Array | undefined;

function getTable(): Uint32Array {
  if (!table) {
    table = new Uint32Array(256);

    for (let i = 0; i < 256; i++) {
      let value = i;

      for (let bit = 0; bit < 8; bit++) {
        value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
      }

      table[i] = value;
    }
  }

  return table;
}

/** Options for {@link crc32}. */
export interface Crc32Options {
  /** The checksum of the data before this, to carry on from. Defaults to `0`. */
  previous?: number;
}

/**
 * Computes the CRC-32 checksum used by ZIP, gzip and PNG.
 *
 * It detects accidental damage only. Anyone can craft data to match a given
 * checksum, so use `sha256` or `hmacSHA256` wherever that matters.
 *
 * @param {string | Uint8Array} input The data. A string is read as UTF-8.
 * @param {Crc32Options} [options] The options.
 * @param {number} [options.previous=0] The checksum of the preceding data.
 * @returns {number} The checksum, as an unsigned 32-bit integer.
 * @throws {TypeError} If `input` is neither a string nor a `Uint8Array`.
 *
 * @example
 * crc32('123456789') //=> 3421780262
 *
 * @example
 * crc32('6789', { previous: crc32('12345') }) //=> 3421780262
 */
export default function crc32(
  input: string | Uint8Array,
  options: Crc32Options = {},
): number {
  if (typeof input !== 'string' && !(input instanceof Uint8Array)) {
    throw new TypeError('Expected a string or Uint8Array to checksum.');
  }

  const bytes = typeof input === 'string' ? stringToBytes(input) : input;
  const lookup = getTable();
  let crc = ~(options.previous ?? 0);

  for (let i = 0; i < bytes.length; i++) {
    crc = lookup[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }

  return ~crc >>> 0;
}
