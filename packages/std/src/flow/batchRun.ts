import longTimeout, { type LongTimeout } from '../timing/longTimeout';
import validateFlowNumber from './validateFlowNumber';

export interface BatchRunOptions {
  /** The most calls one batch may hold. Defaults to `Infinity`. */
  limit?: number;
  /** How long to keep collecting calls before flushing. Defaults to `0`. */
  delay?: number;
}

/**
 * Creates a batched function that collects calls and processes them in groups.
 *
 * @example
 * const batchFetch = batchRun(async (batch) => {
 *   // batch is an array of arguments: [[1], [2], [3]]
 *   return await fetchUsers(batch.map(args => args[0]));
 * }, { limit: 10, delay: 50 });
 *
 * const user1 = batchFetch(1);
 * const user2 = batchFetch(2);
 */
export default function batchRun<T extends any[], R>(
  batchProcessor: (argsList: T[]) => Promise<R[]>,
  options: BatchRunOptions = {},
): (...args: T) => Promise<R> {
  const limit = options.limit ?? Number.POSITIVE_INFINITY;
  const delay = options.delay ?? 0;

  validateFlowNumber(limit, 'Limit', {
    integer: true,
    min: 1,
    allowInfinity: true,
  });
  validateFlowNumber(delay, 'Delay', { min: 0 });

  let queue: {
    args: T;
    resolve: (val: R) => void;
    reject: (err: any) => void;
  }[] = [];
  let timeoutId: LongTimeout | undefined;

  async function processQueue() {
    const currentQueue = queue;
    queue = [];
    timeoutId?.clear();
    timeoutId = undefined;

    try {
      const results = await batchProcessor(
        currentQueue.map((item) => item.args),
      );
      if (results.length !== currentQueue.length) {
        throw new Error(
          `batchProcessor must return exactly ${currentQueue.length} result(s).`,
        );
      }
      currentQueue.forEach((item, index) => {
        item.resolve(results[index]);
      });
    } catch (error) {
      currentQueue.forEach((item) => item.reject(error));
    }
  }

  return (...args: T): Promise<R> =>
    new Promise((resolve, reject) => {
      queue.push({ args, resolve, reject });

      if (queue.length >= limit) {
        processQueue();
      } else if (timeoutId === undefined) {
        timeoutId = longTimeout(processQueue, delay);
      }
    });
}
