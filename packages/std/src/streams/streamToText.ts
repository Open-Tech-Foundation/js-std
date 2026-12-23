import { limitExceeded, validateLimit } from './streamLimit';

// The final flush is spelled `decode(EMPTY)` rather than `decode()`, because
// some runtimes reject the no-argument call the spec allows. The two are
// equivalent: both flush whatever bytes were held back for a partial character.
const EMPTY = new Uint8Array(0);

/** The UTF-8 size of a string, without allocating the encoded bytes. */
function utf8Length(str: string): number {
  let length = 0;

  for (let i = 0; i < str.length; i++) {
    const unit = str.charCodeAt(i);

    if (unit < 0x80) length += 1;
    else if (unit < 0x800) length += 2;
    // Each half of a surrogate pair counts for two of the pair's four bytes.
    else if (unit >= 0xd800 && unit <= 0xdfff) length += 2;
    else length += 3;
  }

  return length;
}

/** Options for {@link streamToText}. */
export interface StreamToTextOptions {
  /** The most bytes to read, counting text chunks as UTF-8. Unlimited by default. */
  maxBytes?: number;
}

/**
 * Reads a stream fully into a string.
 *
 * Byte chunks are decoded as UTF-8 across chunk boundaries, so a multi-byte
 * character split between two chunks still decodes correctly. String chunks are
 * concatenated as they are.
 *
 * @param {ReadableStream<Uint8Array | string>} stream The stream to drain.
 * @param {number} [options.maxBytes=Infinity] The most bytes to read, counting text chunks as UTF-8.
 * @returns {Promise<string>} The decoded text.
 * @throws {RangeError} If the stream passes `maxBytes`; the stream is cancelled.
 *
 * @example
 * await streamToText(response.body) //=> 'Hello World'
 */
export default async function streamToText(
  stream: ReadableStream<Uint8Array | string>,
  options: StreamToTextOptions = {},
): Promise<string> {
  const { maxBytes = Number.POSITIVE_INFINITY } = options;

  validateLimit(maxBytes, 'maxBytes');

  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let out = '';
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      if (maxBytes !== Number.POSITIVE_INFINITY) {
        size +=
          typeof value === 'string' ? utf8Length(value) : value.byteLength;

        if (size > maxBytes) {
          throw limitExceeded(
            reader,
            `streamToText: the stream is larger than ${maxBytes} bytes.`,
          );
        }
      }

      out +=
        typeof value === 'string'
          ? value
          : decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }

  // Flush any bytes held back for a partial character.
  return out + decoder.decode(EMPTY);
}
