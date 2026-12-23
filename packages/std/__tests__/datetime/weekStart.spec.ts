import { describe, expect, test } from 'runtime:test';

import { DateTime } from '../../src';

const ymd = (dt: DateTime) => dt.format('yyyy-MM-dd HH:mm:ss.SSS');

describe('DateTime weekStartsOn', () => {
  // A Wednesday. Made inside the tests, for runtimes without `Intl`.
  const wednesday = () => new DateTime('2026-07-29T14:30:00');

  test('defaults to Monday', () => {
    expect(ymd(wednesday().startOf('week'))).toBe('2026-07-27 00:00:00.000');
    expect(ymd(wednesday().endOf('week'))).toBe('2026-08-02 23:59:59.999');
  });

  test('starts on the day asked for', () => {
    const starts = [27, 28, 29, 23, 24, 25, 26];
    starts.forEach((day, i) => {
      const start = wednesday().startOf('week', { weekStartsOn: i + 1 });
      expect(start.format('d')).toBe(String(day));
      expect(start.dayOfWeek).toBe(i + 1);
    });
    expect(ymd(wednesday().endOf('week', { weekStartsOn: 7 }))).toBe(
      '2026-08-01 23:59:59.999',
    );
  });

  test('leaves other units alone', () => {
    expect(wednesday().startOf('month', { weekStartsOn: 7 }).day).toBe(1);
  });

  test('rejects anything but 1 to 7', () => {
    for (const weekStartsOn of [0, 8, 1.5, Number.NaN, '7' as any]) {
      expect(() => wednesday().startOf('week', { weekStartsOn })).toThrow(
        RangeError,
      );
      expect(() => wednesday().endOf('week', { weekStartsOn })).toThrow(
        RangeError,
      );
    }
  });
});
