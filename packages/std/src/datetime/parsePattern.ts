import { daysInMonth, utcFromParts } from './civil';
import { TOKENS, nameFormatter } from './formatTokens';
import type { DateTimeFields } from './types';

type Key =
  | keyof DateTimeFields
  | 'shortYear'
  | 'hour12'
  | 'meridiem'
  | 'dayOfWeek'
  | 'offsetMs';

/** The tokens that are a plain number: where it goes, and its digits. */
const NUMBERS: Record<string, [Key, min: number, max: number]> = {
  yyyy: ['year', 4, 4],
  yy: ['shortYear', 2, 2],
  MM: ['month', 2, 2],
  M: ['month', 1, 2],
  dd: ['day', 2, 2],
  d: ['day', 1, 2],
  HH: ['hour', 2, 2],
  H: ['hour', 1, 2],
  hh: ['hour12', 2, 2],
  h: ['hour12', 1, 2],
  mm: ['minute', 2, 2],
  m: ['minute', 1, 2],
  ss: ['second', 2, 2],
  s: ['second', 1, 2],
  SSS: ['millisecond', 3, 3],
};

const NAMES: Record<string, [Key, Intl.DateTimeFormatOptions]> = {
  MMMM: ['month', { month: 'long' }],
  MMM: ['month', { month: 'short' }],
  EEEE: ['dayOfWeek', { weekday: 'long' }],
  EEE: ['dayOfWeek', { weekday: 'short' }],
};

const LIMITS: [Key, number, number][] = [
  ['month', 1, 12],
  ['day', 1, 31],
  ['hour', 0, 23],
  ['hour12', 1, 12],
  ['minute', 0, 59],
  ['second', 0, 59],
];

export interface ParsedPattern {
  fields: Required<DateTimeFields>;
  offsetMs: number | null;
  zoneId: string | null;
}

/** The names a locale gives to the months or weekdays, first to last. */
function namesFor(
  key: Key,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions,
): string[] {
  const formatter = nameFormatter(locale, options);

  return key === 'month'
    ? Array.from({ length: 12 }, (_, i) =>
        formatter.format(new Date(utcFromParts(2024, i + 1, 15, 12))),
      )
    : // 1 January 2024 was a Monday.
      Array.from({ length: 7 }, (_, i) =>
        formatter.format(new Date(utcFromParts(2024, 1, i + 1, 12))),
      );
}

/** Reads `input` against a `format` pattern. Everything has to match. */
export default function parsePattern(
  input: string,
  pattern: string,
  locale?: string,
): ParsedPattern {
  const fail = (reason: string): never => {
    throw new RangeError(
      `Cannot read '${input.slice(0, 100)}' as '${pattern}': ${reason}.`,
    );
  };

  const values = new Map<Key, number>();
  let zoneId: string | null = null;
  let position = 0;

  const put = (key: Key, value: number): void => {
    if (values.has(key) && values.get(key) !== value) {
      fail(`it gives two different values for the ${key}`);
    }

    values.set(key, value);
  };

  const literal = (text: string): void => {
    if (!input.startsWith(text, position)) {
      fail(`expected '${text}' at position ${position}`);
    }

    position += text.length;
  };

  /** Takes what a sticky expression matches here. */
  const take = (expression: RegExp, token: string): string => {
    expression.lastIndex = position;
    const match = expression.exec(input);

    if (!match) {
      return fail(`expected ${token} at position ${position}`);
    }

    position += match[0].length;

    return match[0];
  };

  const read = (token: string): void => {
    if (Object.hasOwn(NUMBERS, token)) {
      const [key, min, max] = NUMBERS[token];
      put(key, Number(take(new RegExp(`\\d{${min},${max}}`, 'y'), token)));
      return;
    }

    if (Object.hasOwn(NAMES, token)) {
      const [key, options] = NAMES[token];
      const names = namesFor(key, locale, options);
      let found = -1;

      // The longest one that fits, since one name can begin another.
      names.forEach((name, i) => {
        const text = input.slice(position, position + name.length);

        if (
          name !== '' &&
          text.toLowerCase() === name.toLowerCase() &&
          (found === -1 || name.length > names[found].length)
        ) {
          found = i;
        }
      });

      if (found === -1) {
        fail(`expected ${token} at position ${position}`);
      }

      position += names[found].length;
      put(key, found + 1);
      return;
    }

    switch (token) {
      case 'a':
        put('meridiem', /p/i.test(take(/[ap]m/iy, token)) ? 12 : 0);
        return;
      case 'ZZ':
      case 'Z': {
        const text = take(/Z|[+-]\d{2}:?[0-5]\d/y, token);
        const digits = text.replace(':', '');
        const minutes =
          text === 'Z'
            ? 0
            : Number(digits.slice(1, 3)) * 60 + Number(digits.slice(3));

        if (minutes >= 24 * 60) {
          fail('the offset is out of range');
        }

        put('offsetMs', (text[0] === '-' ? -minutes : minutes) * 60_000 + 0);
        return;
      }
      case 'zzz':
        zoneId = take(/[A-Za-z][\w+-]*(?:\/[\w+-]+)*/y, token);
        return;
      default:
        throw new RangeError(`The ${token} token can only be used to format.`);
    }
  };

  let index = 0;

  for (const match of pattern.matchAll(TOKENS)) {
    literal(pattern.slice(index, match.index));
    index = match.index + match[0].length;

    if (match[1] === undefined) {
      read(match[0]);
    } else {
      literal(match[1] === '' ? "'" : match[1]);
    }
  }

  literal(pattern.slice(index));

  if (position !== input.length) {
    fail(`there is more text at position ${position}`);
  }

  const shortYear = values.get('shortYear');

  if (shortYear !== undefined) {
    const year = values.get('year');

    // The POSIX rule: 69–99 are the 1900s and 00–68 the 2000s.
    if (year === undefined) {
      put('year', shortYear + (shortYear < 69 ? 2000 : 1900));
    } else if (year % 100 !== shortYear) {
      fail('it gives two different values for the year');
    }
  }

  for (const [key, min, max] of LIMITS) {
    const value = values.get(key);

    if (value !== undefined && (value < min || value > max)) {
      fail(`the ${key === 'hour12' ? 'hour' : key} is out of range`);
    }
  }

  const hour12 = values.get('hour12');
  const meridiem = values.get('meridiem');

  if (hour12 !== undefined) {
    if (meridiem === undefined) {
      fail('a 12-hour time needs the a token');
    }

    put('hour', (hour12 % 12) + (meridiem as number));
  } else if (
    meridiem !== undefined &&
    meridiem !== ((values.get('hour') ?? -1) < 12 ? 0 : 12)
  ) {
    fail('the AM or PM does not match the hour');
  }

  const year = values.get('year');

  if (year === undefined) {
    return fail('it has no year');
  }

  if (values.has('day') && !values.has('month')) {
    fail('it has a day but no month');
  }

  const month = values.get('month') ?? 1;
  const day = values.get('day') ?? 1;

  if (day > daysInMonth(year, month)) {
    fail('the day is out of range');
  }

  const dayOfWeek = values.get('dayOfWeek');
  const actual = new Date(utcFromParts(year, month, day)).getUTCDay() || 7;

  if (dayOfWeek !== undefined && dayOfWeek !== actual) {
    fail('the weekday does not match the date');
  }

  return {
    fields: {
      year,
      month,
      day,
      hour: values.get('hour') ?? 0,
      minute: values.get('minute') ?? 0,
      second: values.get('second') ?? 0,
      millisecond: values.get('millisecond') ?? 0,
    },
    offsetMs: values.get('offsetMs') ?? null,
    zoneId,
  };
}
