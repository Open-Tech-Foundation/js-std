import validateFlowNumber from '../flow/validateFlowNumber';

/** Rejects a limit that is not a non-negative integer or `Infinity`. */
export function validateLimit(limit: number, name: string): void {
  validateFlowNumber(limit, `The ${name} option`, {
    integer: true,
    allowInfinity: true,
  });
}

/**
 * Cancels the source and returns the error to throw.
 *
 * The cancellation is not awaited: a source that never settles it would
 * otherwise turn a limit into a hang.
 */
export function limitExceeded(
  reader: ReadableStreamDefaultReader<unknown>,
  message: string,
): RangeError {
  const error = new RangeError(message);
  reader.cancel(error).catch(() => {});

  return error;
}
