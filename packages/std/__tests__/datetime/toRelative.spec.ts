import { describe, expect, test } from 'runtime:test';

import { DateTime } from '../../src';

// Made inside the tests: a runtime without `Intl` cannot build one, and throwing
// here would take the whole matrix bundle down.
const noon = () => new DateTime('2026-07-29T12:00:00');
const say = (iso: string, options: any = {}) =>
  new DateTime(iso).toRelative('en-US', { relativeTo: noon(), ...options });

describe('DateTime.toRelative', () => {
  test('uses the largest unit with a whole step in it', () => {
    const cases: [string, string][] = [
      ['2024-08-29T12:00:00', '1 year ago'],
      ['2026-04-20T12:00:00', '3 months ago'],
      ['2026-07-19T12:00:00', '10 days ago'],
      ['2026-07-31T12:00:00', 'in 2 days'],
      ['2026-07-29T09:01:00', '2 hours ago'],
      ['2026-07-29T12:59:59', 'in 59 minutes'],
      ['2026-07-29T11:59:59', '1 second ago'],
      ['2026-07-29T11:59:59.500', 'in 0 seconds'],
      ['2026-07-29T12:00:00', 'in 0 seconds'],
    ];
    for (const [iso, expected] of cases) {
      expect(say(iso)).toBe(expected);
    }
  });

  test('uses the unit asked for', () => {
    expect(say('2026-07-08T12:00:00', { unit: 'week' })).toBe('3 weeks ago');
    expect(say('2027-02-01', { unit: 'quarter' })).toBe('in 2 quarters');
    expect(say('2026-07-29T09:00:00', { unit: 'day' })).toBe('in 0 days');
  });

  test('measures from now by default', () => {
    expect(DateTime.now().add({ days: 2, hours: 1 }).toRelative('en-US')).toBe(
      'in 2 days',
    );
  });

  test('rejects bad options', () => {
    expect(() => say('2026-07-01', { unit: 'millisecond' })).toThrow(
      RangeError,
    );
    expect(() => say('2026-07-01', { unit: 'days' })).toThrow(RangeError);
    expect(() => say('2026-07-01', { relativeTo: new Date() })).toThrow(
      TypeError,
    );
  });

  test('falls back to English without Intl.RelativeTimeFormat', () => {
    const intl = (globalThis.Intl ?? {}) as Record<string, unknown>;
    const original = intl.RelativeTimeFormat;
    intl.RelativeTimeFormat = undefined;
    try {
      expect(
        new DateTime('2026-04-20').toRelative('fr', { relativeTo: noon() }),
      ).toBe('3 months ago');
      expect(say('2027-02-01', { unit: 'quarter' })).toBe('in 2 quarters');
    } finally {
      intl.RelativeTimeFormat = original;
    }
  });
});

if (typeof globalThis.Intl?.RelativeTimeFormat === 'function') {
  describe("DateTime.toRelative with numeric: 'auto'", () => {
    const auto = (iso: string, options = {}) =>
      say(iso, { numeric: 'auto', ...options });

    test('says yesterday and tomorrow only when true', () => {
      expect(auto('2026-07-28T09:00:00')).toBe('yesterday');
      expect(auto('2026-07-30T13:00:00')).toBe('tomorrow');
      // 47 hours ago, but the day before yesterday.
      expect(auto('2026-07-27T13:00:00')).toBe('1 day ago');
      // Late yesterday is still better told in hours.
      expect(auto('2026-07-28T22:00:00')).toBe('14 hours ago');
      // 13 months ago, in the year before last year.
      expect(
        new DateTime('2024-12-01').toRelative('en-US', {
          relativeTo: new DateTime('2026-01-02'),
          numeric: 'auto',
        }),
      ).toBe('1 year ago');
    });

    test('counts calendar steps for a unit asked for', () => {
      expect(auto('2026-07-28T22:00:00', { unit: 'day' })).toBe('yesterday');
      expect(auto('2026-07-29T23:00:00', { unit: 'day' })).toBe('today');
      expect(auto('2026-06-30T23:00:00', { unit: 'month' })).toBe('last month');
      expect(auto('2026-08-03', { unit: 'week' })).toBe('next week');
    });

    test('goes by the time zone of the instance', () => {
      const dt = new DateTime('2026-07-28T20:00Z');
      const from = new DateTime('2026-07-29T12:00Z');
      const options = {
        relativeTo: from,
        unit: 'day',
        numeric: 'auto',
      } as const;
      expect(dt.toRelative('en-US', options)).toBe('yesterday');
      // Already the 29th in Kolkata.
      expect(dt.withTimeZone('Asia/Kolkata').toRelative('en-US', options)).toBe(
        'today',
      );
    });
  });
}
