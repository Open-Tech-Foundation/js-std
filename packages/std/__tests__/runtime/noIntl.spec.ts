import { describe, expect, test } from 'runtime:test';

import { DateTime, formatList } from '../../src';

/** Runs `fn` as on a runtime with no `Intl` at all, such as LLRT 0.10. */
function withoutIntl(fn: () => void): void {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Intl');

  Object.defineProperty(globalThis, 'Intl', {
    value: undefined,
    configurable: true,
    writable: true,
  });

  try {
    fn();
  } finally {
    if (original) {
      Object.defineProperty(globalThis, 'Intl', original);
    } else {
      Reflect.deleteProperty(globalThis, 'Intl');
    }
  }
}

describe('Runtimes without Intl', () => {
  test('formatList falls back to English', () => {
    withoutIntl(() => {
      expect(formatList(['a', 'b', 'c'])).toBe('a, b, and c');
    });
  });

  test('DateTime names what is missing rather than blaming the zone', () => {
    withoutIntl(() => {
      expect(() => new DateTime('2026-07-29')).toThrow('Intl.DateTimeFormat');
    });
  });
});
