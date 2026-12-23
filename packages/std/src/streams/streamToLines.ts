import { limitExceeded, validateLimit } from './streamLimit';

// The final flush is spelled `decode(EMPTY)` rather than `decode()`, because
// some runtimes reject the no-argument call the spec allows. The two are
// equivalent: both flush whatever bytes were held back for a partial character.
const EMPTY = new Uint8Array(0);

/** Options for {@link streamToLines}. */
export interface StreamToLinesOptions {
  /** The longest line to accept, in characters, excluding its terminator. Unlimited by default. */
  maxLineLength?: number;
}

async function* lines(
  stream: ReadableStream<Uint8Array | string>,
  maxLineLength: number,
): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  // The unfinished line, kept in pieces: searching or joining it again for each
  // chunk would be quadratic when a long line arrives in many of them.
  let pending: string[] = [];
  let pendingLength = 0;

  const finish = (): string => {
    const joined = pending.join('');
    const line = joined.endsWith('\r') ? joined.slice(0, -1) : joined;
    pending = [];
    pendingLength = 0;

    if (line.length > maxLineLength) {
      throw tooLong();
    }

    return line;
  };

  const tooLong = (): RangeError =>
    limitExceeded(
      reader,
      `streamToLines: a line is longer than ${maxLineLength} characters.`,
    );

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      const chunk =
        typeof value === 'string'
          ? value
          : decoder.decode(value, { stream: true });

      let start = 0;
      let index = chunk.indexOf('\n');

      while (index !== -1) {
        pending.push(chunk.slice(start, index));

        yield finish();

        start = index + 1;
        index = chunk.indexOf('\n', start);
      }

      if (start < chunk.length) {
        pending.push(chunk.slice(start));
        pendingLength += chunk.length - start;

        // One over is still allowed here: it may be the `\r` of a `\r\n`.
        if (pendingLength > maxLineLength + 1) {
          throw tooLong();
        }
      }
    }

    pending.push(decoder.decode(EMPTY));

    // Whatever is left is a final line only if it is not empty, so a trailing
    // newline does not invent one.
    if (pending.some((part) => part !== '')) {
      yield finish();
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Reads a stream and yields it one line at a time, without buffering the whole
 * body first.
 *
 * This is the shape most line-oriented sources want — log tails, NDJSON, CSV,
 * server-sent events. Both `\n` and `\r\n` terminate a line, and neither is
 * included in the yielded value. A trailing terminator does not produce a final
 * empty line, but a blank line in the middle is preserved.
 *
 * @param {ReadableStream<Uint8Array | string>} stream The stream to read.
 * @param {number} [options.maxLineLength=Infinity] The longest line to accept, in characters.
 * @returns {AsyncGenerator<string>} The lines, in order.
 * @throws {RangeError} If a line passes `maxLineLength`; the stream is cancelled.
 *
 * @example
 * for await (const line of streamToLines(response.body)) {
 *   console.log(JSON.parse(line));
 * }
 */
export default function streamToLines(
  stream: ReadableStream<Uint8Array | string>,
  options: StreamToLinesOptions = {},
): AsyncGenerator<string> {
  const { maxLineLength = Number.POSITIVE_INFINITY } = options;

  // Eagerly, so a bad argument throws at the call that made it rather than on
  // the first pull.
  validateLimit(maxLineLength, 'maxLineLength');

  return lines(stream, maxLineLength);
}
