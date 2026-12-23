import { limitExceeded, validateLimit } from './streamLimit';

/** Options for {@link streamToBytes}. */
export interface StreamToBytesOptions {
  /** The most bytes to read. Unlimited by default. */
  maxBytes?: number;
}

/**
 * Reads a byte stream fully into a single `Uint8Array`.
 *
 * @param {ReadableStream<Uint8Array>} stream The stream to drain.
 * @param {number} [options.maxBytes=Infinity] The most bytes to read.
 * @returns {Promise<Uint8Array>} The concatenated bytes.
 * @throws {RangeError} If the stream passes `maxBytes`; the stream is cancelled.
 *
 * @example
 * await streamToBytes(response.body) //=> Uint8Array [...]
 */
export default async function streamToBytes(
  stream: ReadableStream<Uint8Array>,
  options: StreamToBytesOptions = {},
): Promise<Uint8Array> {
  const { maxBytes = Number.POSITIVE_INFINITY } = options;

  validateLimit(maxBytes, 'maxBytes');

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      length += value.length;

      if (length > maxBytes) {
        throw limitExceeded(
          reader,
          `streamToBytes: the stream is larger than ${maxBytes} bytes.`,
        );
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  // Concatenate once at the end rather than reallocating per chunk.
  const out = new Uint8Array(length);
  let offset = 0;

  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }

  return out;
}
