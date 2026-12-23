import { describe, expect, test } from 'runtime:test';

import { DateTime, Duration } from '../../src';

const ymd = (dt: DateTime) => dt.format('yyyy-MM-dd');

describe('DateTime quarters', () => {
  test('reads the quarter of every month', () => {
    const quarters = Array.from(
      { length: 12 },
      (_, i) => new DateTime({ year: 2026, month: i + 1, day: 1 }).quarter,
    );
    expect(quarters).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
  });

  test('truncates and ends', () => {
    const dt = new DateTime('2026-11-15T10:00');
    expect(ymd(dt.startOf('quarter'))).toBe('2026-10-01');
    expect(dt.endOf('quarter').format('yyyy-MM-dd HH:mm:ss.SSS')).toBe(
      '2026-12-31 23:59:59.999',
    );
  });

  test('adds and subtracts, clamping the day', () => {
    const dt = new DateTime('2025-11-30');
    expect(ymd(dt.add({ quarters: 1 }))).toBe('2026-02-28');
    expect(ymd(dt.add({ quarters: 1, days: 1 }))).toBe('2026-03-01');
    expect(ymd(dt.subtract({ quarters: 4 }))).toBe('2024-11-30');
    expect(() => dt.add({ quarters: 0.5 })).toThrow('quarters');
  });

  test('counts whole quarters in both directions', () => {
    const diff = (a: string, b: string) =>
      new DateTime(a).diff(new DateTime(b), 'quarter');
    expect(diff('2026-07-01', '2026-01-01')).toBe(2);
    expect(diff('2026-06-30', '2026-01-01')).toBe(1);
    expect(diff('2026-01-01', '2026-06-30')).toBe(-1);
    expect(diff('2026-02-28', '2026-01-01')).toBe(0);
    expect(diff('2026-02-28', '2025-11-30')).toBe(1);
  });

  test('steps through a range', () => {
    const range = DateTime.range(
      new DateTime('2026-01-31'),
      new DateTime('2027-01-01'),
      { step: { quarters: 1 } },
    );
    expect([...range].map(ymd)).toEqual([
      '2026-01-31',
      '2026-04-30',
      '2026-07-31',
      '2026-10-31',
    ]);
  });

  test('formats with Q, and the letter in quotes', () => {
    expect(new DateTime('2026-07-29').format("'Q'Q yyyy")).toBe('Q3 2026');
  });

  test('Duration still has no quarters', () => {
    const [a, b] = [new DateTime('2026-01-01'), new DateTime('2026-07-01')];
    expect(() =>
      Duration.between(a, b, { largestUnit: 'quarter' as any }),
    ).toThrow(RangeError);
    expect(ymd(a.add(new Duration({ months: 1 })))).toBe('2026-02-01');
  });
});
