import { describe, expect, test } from 'runtime:test';

import { DateTime } from '../../src';

// Made inside the tests: a runtime without `Intl` cannot build one, and throwing
// here would take the whole matrix bundle down.
const at = () => new DateTime('2026-07-29T14:30:00');
const same = (other: string, unit: any, options?: any) =>
  at().isSame(new DateTime(other), unit, options);

describe('DateTime.isSame', () => {
  test('compares the unit and everything above it', () => {
    expect(same('2026-07-29T00:00', 'day')).toBe(true);
    expect(same('2026-07-30T00:00', 'day')).toBe(false);
    expect(same('2026-07-01', 'month')).toBe(true);
    expect(same('2025-07-29', 'month')).toBe(false);
    expect(same('2026-09-30', 'quarter')).toBe(true);
    expect(same('2026-01-01', 'year')).toBe(true);
    expect(same('2026-07-29T14:59', 'hour')).toBe(true);
    expect(same('2026-07-29T14:30:00.001', 'millisecond')).toBe(false);
  });

  test('takes a week start', () => {
    // Sunday 26 July 2026.
    expect(same('2026-07-26', 'week')).toBe(false);
    expect(same('2026-07-26', 'week', { weekStartsOn: 7 })).toBe(true);
  });

  test('uses the time zone of the instance it is called on', () => {
    const utc = new DateTime('2026-07-29T20:00Z');
    const next = new DateTime('2026-07-30T01:00Z');
    expect(utc.isSame(next, 'day')).toBe(false);
    // Both are 30 July in Kolkata.
    expect(utc.withTimeZone('Asia/Kolkata').isSame(next, 'day')).toBe(true);
  });

  test('tells the two passes of a repeated hour apart', () => {
    const pass = (disambiguation: 'earlier' | 'later') =>
      new DateTime('2026-11-01T01:30', {
        timeZone: 'America/New_York',
        disambiguation,
      });
    expect(pass('earlier').isSame(pass('later'), 'hour')).toBe(false);
    expect(pass('earlier').isSame(pass('later'), 'day')).toBe(true);
  });

  test('rejects bad arguments', () => {
    expect(() => at().isSame('2026-07-29' as any, 'day')).toThrow(TypeError);
    expect(() => same('2026-07-29', 'days')).toThrow(RangeError);
  });
});
