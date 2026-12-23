import { describe, expect, test } from 'runtime:test';

import { DateTime, seededRandom } from '../../src';

const iso = (input: string, pattern: string, options?: any) =>
  DateTime.parse(input, pattern, options).toISOString();
const reads = (input: string, pattern: string, options?: any) =>
  DateTime.parse(input, pattern, options).format('yyyy-MM-dd HH:mm:ss.SSS');

// LLRT's `Intl` gives no month or weekday names, so there is nothing to match.
const hasNames =
  typeof globalThis.Intl?.DateTimeFormat === 'function' &&
  new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(
    new Date(0),
  ) === 'January';

describe('DateTime.parse', () => {
  test('reads numeric patterns', () => {
    const cases: [string, string, string][] = [
      ['29/07/2026', 'dd/MM/yyyy', '2026-07-29 00:00:00.000'],
      ['7/4/2026', 'M/d/yyyy', '2026-07-04 00:00:00.000'],
      ['20260729143015250', 'yyyyMMddHHmmssSSS', '2026-07-29 14:30:15.250'],
      ['2026', 'yyyy', '2026-01-01 00:00:00.000'],
      ['07.2026', 'MM.yyyy', '2026-07-01 00:00:00.000'],
      ['0050-01-02', 'yyyy-MM-dd', '0050-01-02 00:00:00.000'],
      ['29-07-68', 'dd-MM-yy', '2068-07-29 00:00:00.000'],
      ['29-07-69', 'dd-MM-yy', '1969-07-29 00:00:00.000'],
      ["2026 o'clock 5", "yyyy 'o''''clock' H", '2026-01-01 05:00:00.000'],
    ];
    for (const [input, pattern, expected] of cases) {
      expect(reads(input, pattern)).toBe(expected);
    }
  });

  test('reads a 12-hour clock', () => {
    const at = (time: string) =>
      DateTime.parse(`2026-01-01 ${time}`, 'yyyy-MM-dd h:mm a').format('HH:mm');
    expect(at('12:00 AM')).toBe('00:00');
    expect(at('1:05 am')).toBe('01:05');
    expect(at('12:30 PM')).toBe('12:30');
    expect(at('11:59 pm')).toBe('23:59');
  });

  test('applies zones and offsets as an ISO string does', () => {
    const timeZone = 'Asia/Kolkata';
    const wall = '2026-07-29 14:30';
    const pattern = 'yyyy-MM-dd HH:mm';
    expect(iso(wall, pattern, { timeZone })).toBe(
      '2026-07-29T14:30:00.000+05:30[Asia/Kolkata]',
    );
    for (const [text, token] of [
      ['+05:30', 'ZZ'],
      ['+0530', 'Z'],
      ['Asia/Kolkata', 'zzz'],
    ]) {
      expect(iso(`${wall} ${text}`, `${pattern} ${token}`, { timeZone })).toBe(
        '2026-07-29T14:30:00.000+05:30[Asia/Kolkata]',
      );
      expect(
        DateTime.parse(`${wall} ${text}`, `${pattern} ${token}`).epochMs,
      ).toBe(Date.UTC(2026, 6, 29, 9));
    }
    expect(
      iso(`${wall} Asia/Kolkata`, `${pattern} zzz`, { timeZone: 'UTC' }),
    ).toBe('2026-07-29T09:00:00.000+00:00[UTC]');
    expect(DateTime.parse(`${wall} Z`, `${pattern} ZZ`).offsetMs).toBe(0);
    expect(() =>
      DateTime.parse('2026-03-08 02:30', pattern, {
        timeZone: 'America/New_York',
        disambiguation: 'reject',
      }),
    ).toThrow(RangeError);
  });

  test('rejects text that does not match exactly', () => {
    const bad: [string, string][] = [
      ['', 'yyyy'],
      ['29/7/2026', 'dd/MM/yyyy'],
      ['29-07-2026', 'dd/MM/yyyy'],
      ['29/07/2026 ', 'dd/MM/yyyy'],
      [' 29/07/2026', 'dd/MM/yyyy'],
      ['29/07/26', 'dd/MM/yyyy'],
      ['٢٩/07/2026', 'dd/MM/yyyy'],
      ['2026-07-29 10', 'yyyy-MM-dd'],
      ['2026 +25:00', 'yyyy ZZ'],
      ['2026 Nowhere/Land', 'yyyy zzz'],
    ];
    for (const [input, pattern] of bad) {
      expect(() => DateTime.parse(input, pattern)).toThrow(RangeError);
    }
  });

  test('rejects impossible or contradictory dates', () => {
    const bad: [string, string][] = [
      ['31/02/2026', 'dd/MM/yyyy'],
      ['29/02/2025', 'dd/MM/yyyy'],
      ['00/01/2026', 'dd/MM/yyyy'],
      ['01/13/2026', 'dd/MM/yyyy'],
      ['2026 24:00', 'yyyy HH:mm'],
      ['2026 10:60', 'yyyy HH:mm'],
      ['2026 13 PM', 'yyyy hh a'],
      ['2026 00 AM', 'yyyy hh a'],
      ['2026 13 AM', 'yyyy HH a'],
      ['2026 07 08', 'yyyy MM M'],
      ['2026 25', 'yyyy yy'],
    ];
    for (const [input, pattern] of bad) {
      expect(() => DateTime.parse(input, pattern)).toThrow(RangeError);
    }
  });

  test('rejects patterns that cannot be parsed', () => {
    expect(() => DateTime.parse('10:30', 'HH:mm')).toThrow('no year');
    expect(() => DateTime.parse('2026 5', 'yyyy d')).toThrow('no month');
    expect(() => DateTime.parse('2026 5', 'yyyy h')).toThrow('12-hour');
    for (const token of ['Q', 'DDD', 'ww']) {
      expect(() => DateTime.parse('2026 1', `yyyy ${token}`)).toThrow(
        'only be used to format',
      );
    }
    expect(() => DateTime.parse(5 as any, 'yyyy')).toThrow(TypeError);
    expect(() => DateTime.parse('2026', undefined as any)).toThrow(TypeError);
  });

  test('takes linear time and gives a short error on hostile input', () => {
    const start = performance.now();
    for (const chunk of ['1', ' ', 'a/', "'"]) {
      const text = chunk.repeat(200_000);
      let message = '';
      try {
        DateTime.parse(`2026${text}!`, 'yyyy zzz');
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message.length > 0 && message.length < 300).toBe(true);
    }
    expect(performance.now() - start).toBeLessThan(500);
  });

  test('reads back whatever format writes', () => {
    const random = seededRandom(3);
    const patterns = [
      'yyyy-MM-dd HH:mm:ss.SSS ZZ',
      'd.M.yyyy h:m:s.SSS a Z',
      "yyyyMMdd'T'HHmmssSSS zzz ZZ",
      ...(hasNames ? ['EEEE, d MMMM yyyy HH:mm:ss.SSS ZZ'] : []),
    ];
    for (let i = 0; i < 400; i++) {
      const dt = new DateTime(Math.floor(random() * 4e12), {
        timeZone: ['UTC', 'Asia/Kolkata', 'America/New_York'][i % 3],
      });
      const pattern = patterns[i % patterns.length];
      const text = dt.format(pattern, 'en-US');
      expect(DateTime.parse(text, pattern, { locale: 'en-US' }).epochMs).toBe(
        dt.epochMs,
      );
    }
  });
});

if (hasNames) {
  describe('DateTime.parse with names', () => {
    const locale = 'en-US';

    test('reads months and weekdays in any case', () => {
      expect(reads('29 july 2026', 'd MMMM yyyy', { locale })).toContain(
        '2026-07-29',
      );
      expect(
        reads('WED, Jul 29 2026', 'EEE, MMM d yyyy', { locale }),
      ).toContain('2026-07-29');
      expect(() =>
        DateTime.parse('Mon, Jul 29 2026', 'EEE, MMM d yyyy', { locale }),
      ).toThrow('weekday');
      expect(() =>
        DateTime.parse('29 Juli 2026', 'd MMMM yyyy', { locale }),
      ).toThrow(RangeError);
    });

    test('round-trips every month in other languages', () => {
      for (const lang of ['fr', 'de', 'es', 'ru', 'ja', 'ar', 'hi', 'tr']) {
        for (let month = 1; month <= 12; month++) {
          for (const pattern of ['MMMM yyyy', 'MMM yyyy']) {
            const text = new DateTime({ year: 2026, month, day: 1 }).format(
              pattern,
              lang,
            );
            expect(DateTime.parse(text, pattern, { locale: lang }).month).toBe(
              month,
            );
          }
        }
      }
    });
  });
}
