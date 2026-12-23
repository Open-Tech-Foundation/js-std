/** The longest delay a timer can hold: a signed 32-bit count of milliseconds. */
const MAX_TIMER_MS = 2_147_483_647;

export interface LongTimeout {
  clear: () => void;
}

/**
 * `setTimeout` without the overflow: past 2^31 - 1 ms (about 24.8 days) the
 * built-in fires at once instead of waiting, which turns a very long backoff
 * into no backoff at all. Longer waits are chained here. Internal.
 */
export default function longTimeout(fn: () => void, ms: number): LongTimeout {
  let id: ReturnType<typeof setTimeout>;

  const arm = (remaining: number): void => {
    id =
      remaining > MAX_TIMER_MS
        ? setTimeout(() => arm(remaining - MAX_TIMER_MS), MAX_TIMER_MS)
        : setTimeout(fn, remaining);
  };

  arm(ms);

  return { clear: () => clearTimeout(id) };
}
