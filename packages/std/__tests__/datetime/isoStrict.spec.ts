import { describe, expect, test } from 'runtime:test';

import { DateTime } from '../../src';

describe('DateTime ISO strictness', () => {
  test('rejects a day its month does not have', () => {
    for (const bad of [
      '2026-02-31',
      '2026-04-31',
      '2025-02-29',
      '2026-02-30T10:00Z',
    ]) {
      expect(() => new DateTime(bad)).toThrow('Day out of range');
    }
    expect(new DateTime('2024-02-29').day).toBe(29);
    expect(new DateTime('2000-02-29').day).toBe(29);
  });

  test('accepts 24:00 only as the exact end of a day', () => {
    expect(new DateTime('2026-01-31T24:00').format('yyyy-MM-dd')).toBe(
      '2026-02-01',
    );
    for (const bad of ['2026-01-01T24:30', '2026-01-01T24:00:00.001']) {
      expect(() => new DateTime(bad)).toThrow('Time out of range');
    }
  });

  test('a fields object still clamps', () => {
    expect(new DateTime({ year: 2026, month: 2, day: 31 }).day).toBe(28);
  });
});
