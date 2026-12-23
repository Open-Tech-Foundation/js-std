import { describe, expect, test } from 'runtime:test';

import { DateTime, Duration, takeIter } from '../../src';

const day = (iso: string, timeZone = 'UTC') => {
  const [year, month, d] = iso.split('-').map(Number);
  return new DateTime({ year, month, day: d }, { timeZone });
};
const list = (values: Iterable<DateTime>) =>
  [...values].map((value) => value.format('yyyy-MM-dd'));

describe('DateTime.range', () => {
  test('steps by day, leaving out the end', () => {
    const [a, b] = [day('2024-02-28'), day('2024-03-01')];
    expect(list(DateTime.range(a, b))).toEqual(['2024-02-28', '2024-02-29']);
    expect(list(DateTime.range(a, b, { inclusiveEnd: true }))).toEqual([
      '2024-02-28',
      '2024-02-29',
      '2024-03-01',
    ]);
  });

  test('monthly steps do not drift after a short month', () => {
    const step = { months: 1 };
    expect(
      list(DateTime.range(day('2025-01-31'), day('2025-05-01'), { step })),
    ).toEqual(['2025-01-31', '2025-02-28', '2025-03-31', '2025-04-30']);
  });

  test('takes a Duration, and goes back with a negative step', () => {
    expect(
      list(
        DateTime.range(day('2025-01-15'), day('2025-01-01'), {
          step: new Duration({ weeks: -1 }),
          inclusiveEnd: true,
        }),
      ),
    ).toEqual(['2025-01-15', '2025-01-08', '2025-01-01']);
  });

  test('is empty when the end is not ahead', () => {
    const a = day('2025-01-01');
    expect(list(DateTime.range(a, a))).toEqual([]);
    expect(list(DateTime.range(a, a, { inclusiveEnd: true }))).toHaveLength(1);
    expect(list(DateTime.range(a, day('2024-01-01')))).toEqual([]);
  });

  test('keeps local midnight across a DST change', () => {
    const zone = 'America/New_York';
    const days = [
      ...DateTime.range(day('2025-03-08', zone), day('2025-03-11', zone)),
    ];
    expect(days.map((d) => d.format('dd HH:mm'))).toEqual([
      '08 00:00',
      '09 00:00',
      '10 00:00',
    ]);
  });

  test('is lazy', () => {
    const far = day('9999-01-01');
    expect([
      ...takeIter(
        DateTime.range(day('2025-01-01'), far, { step: { milliseconds: 1 } }),
        3,
      ),
    ]).toHaveLength(3);
  });

  test('rejects a step that cannot move, and bounds that are not dates', () => {
    const [a, b] = [day('2025-01-01'), day('2026-01-01')];
    for (const step of [{}, { days: 0 }, { days: 0.5 }]) {
      expect(() => DateTime.range(a, b, { step })).toThrow(RangeError);
    }
    expect(() => DateTime.range(a, '2026-01-01' as any)).toThrow(TypeError);
    // 31 days forward on the first step, 28 - 31 back on the second.
    expect(() => [
      ...DateTime.range(a, b, { step: { months: 1, days: -30 } }),
    ]).toThrow('one direction');
  });
});
