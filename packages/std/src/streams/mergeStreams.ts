/**
 * Interleaves streams, forwarding every chunk as soon as any source produces
 * it. The result closes once every source has closed, and errors as soon as any
 * source errors.
 *
 * Because the sources are read concurrently, chunk order between them is not
 * defined — only the order within a single source is. Use `concatStreams` when
 * order across sources matters.
 *
 * @param {...ReadableStream<T>} streams The streams to merge.
 * @returns {ReadableStream<T>} A stream over every chunk, as it arrives.
 *
 * @example
 * const events = mergeStreams(clicks, keys);
 * for await (const event of streamToArray(events)) { }
 */
export default function mergeStreams<T>(
  ...streams: ReadableStream<T>[]
): ReadableStream<T> {
  const readers = new Set<ReadableStreamDefaultReader<T>>();
  let waiting: (() => void)[] = [];
  let finished = false;

  const wake = (): void => {
    const resume = waiting;
    waiting = [];
    for (const resolve of resume) {
      resolve();
    }
  };

  /** Ends every source still being read, letting paused pumps run out. */
  const stop = async (reason: unknown): Promise<void> => {
    finished = true;
    wake();
    // The pumps hold the locks, so the sources have to be cancelled through
    // their readers rather than directly.
    await Promise.all([...readers].map((reader) => reader.cancel(reason)));
  };

  return new ReadableStream<T>({
    start(controller) {
      if (streams.length === 0) {
        controller.close();
        return;
      }

      const pump = async (stream: ReadableStream<T>) => {
        const reader = stream.getReader();
        readers.add(reader);

        try {
          while (!finished) {
            const { done, value } = await reader.read();

            if (done || finished) {
              return;
            }

            controller.enqueue(value);

            // Hold off until the consumer catches up. Without this a fast
            // source would be drained into memory whole.
            while (!finished && (controller.desiredSize ?? 0) <= 0) {
              await new Promise<void>((resolve) => waiting.push(resolve));
            }
          }
        } finally {
          readers.delete(reader);
          reader.releaseLock();
        }
      };

      // Not awaited: the sources are read in the background so a slow one
      // never holds up the others.
      Promise.all(streams.map(pump)).then(
        () => {
          if (!finished) {
            controller.close();
          }
        },
        (error) => {
          if (!finished) {
            controller.error(error);
            // The merged stream has failed, so nothing will read the rest.
            stop(error).catch(() => {});
          }
        },
      );
    },

    pull: wake,

    cancel: stop,
  });
}
