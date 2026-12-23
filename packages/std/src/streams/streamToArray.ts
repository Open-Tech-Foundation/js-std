import { limitExceeded, validateLimit } from './streamLimit';

/** Options for {@link streamToArray}. */
export interface StreamToArrayOptions {
  /** The most chunks to read. Unlimited by default. */
  maxItems?: number;
}

/**
 * Reads a stream fully into an array of its chunks.
 *
 * Works on a stream of any chunk type, so it is the general form of
 * `streamToText` and `streamToBytes`.
 *
 * @param {ReadableStream<T>} stream The stream to drain.
 * @param {number} [options.maxItems=Infinity] The most chunks to read.
 * @returns {Promise<T[]>} The chunks, in order.
 * @throws {RangeError} If the stream passes `maxItems`; the stream is cancelled.
 *
 * @example
 * await streamToArray(stream) //=> ['a', 'b', 'c']
 */
export default async function streamToArray<T>(
  stream: ReadableStream<T>,
  options: StreamToArrayOptions = {},
): Promise<T[]> {
  const { maxItems = Number.POSITIVE_INFINITY } = options;

  validateLimit(maxItems, 'maxItems');

  const reader = stream.getReader();
  const chunks: T[] = [];

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      if (chunks.length >= maxItems) {
        throw limitExceeded(
          reader,
          `streamToArray: the stream has more than ${maxItems} chunks.`,
        );
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return chunks;
}
