import {
  assertTimeZone,
  civilBackend,
  dayOfYear,
  daysInMonth,
  fromCivil,
  isLeapYear,
  isoWeek,
  setCivilBackend,
  toCivil,
  utcFromParts,
} from './civil';
import { englishRelative, relativeFormatter } from './durationIntl';
import formatTokens from './formatTokens';
import { getTemporal, hasTemporal } from './hasTemporal';
import parseISO from './parseISO';
import parsePattern from './parsePattern';
import type {
  CivilFields,
  DateTimeFields,
  DateTimeOptions,
  DateTimeParseOptions,
  DateTimePeriod,
  DateTimeRangeOptions,
  DateTimeRelativeOptions,
  DateTimeShift,
  WeekOptions,
} from './types';
import { MS, SHIFT_KEYS, assertPeriod, shiftOf } from './units';

/**
 * Normalises a wall-clock reading by round-tripping it through a UTC instant,
 * which rolls over any out-of-range component — notably the ISO `24:00`
 * end-of-day marker, and the day overflow that day arithmetic produces.
 */
function normalize(fields: Required<DateTimeFields>): Required<DateTimeFields> {
  const date = new Date(
    utcFromParts(
      fields.year,
      fields.month,
      fields.day,
      fields.hour,
      fields.minute,
      fields.second,
      fields.millisecond,
    ),
  );

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
    millisecond: date.getUTCMilliseconds(),
  };
}

const RANGES: Array<[keyof DateTimeFields, number, number]> = [
  ['month', 1, 12],
  ['day', 1, 31],
  ['hour', 0, 24],
  ['minute', 0, 59],
  ['second', 0, 59],
  ['millisecond', 0, 999],
];

/**
 * Validates user-supplied fields and clamps the day to the length of its month,
 * so 31 January with a month set to February lands on the 28th or 29th rather
 * than rolling into March.
 */
function resolveFields(input: DateTimeFields): Required<DateTimeFields> {
  for (const key of ['year', 'month', 'day'] as const) {
    if (input[key] === undefined) {
      throw new RangeError(`A fields object requires ${key}.`);
    }
  }

  if (!Number.isInteger(input.year)) {
    throw new RangeError('The year must be an integer.');
  }

  for (const [key, min, max] of RANGES) {
    const value = input[key];

    if (value === undefined) {
      continue;
    }

    if (!Number.isInteger(value) || value < min || value > max) {
      throw new RangeError(
        `The ${key} must be an integer between ${min} and ${max}. Received: ${value}`,
      );
    }
  }

  const year = input.year;
  const month = input.month;

  return normalize({
    year,
    month,
    day: Math.min(input.day, daysInMonth(year, month)),
    hour: input.hour ?? 0,
    minute: input.minute ?? 0,
    second: input.second ?? 0,
    millisecond: input.millisecond ?? 0,
  });
}

/** The units `toRelative` picks from. Weeks and quarters only when asked for. */
const RELATIVE_UNITS = [
  'year',
  'month',
  'day',
  'hour',
  'minute',
  'second',
] as const;

/**
 * An immutable date and time in an IANA time zone.
 *
 * Backed by the TC39 Temporal API where the runtime provides it, and by
 * `Intl.DateTimeFormat` everywhere else. Both paths implement the same
 * semantics, so behaviour does not change with the host — only the machinery
 * underneath does.
 *
 * Every method returns a new instance; nothing mutates. Months and days are
 * 1-based and `dayOfWeek` runs 1 (Monday) to 7 (Sunday), matching Temporal and
 * ISO-8601 rather than the legacy `Date`.
 *
 * @example
 * const dt = new DateTime('2026-03-08T01:30:00', {
 *   timeZone: 'America/New_York',
 * });
 *
 * dt.format('yyyy-MM-dd HH:mm ZZ');        //=> '2026-03-08 01:30 -05:00'
 * dt.add({ hours: 1 }).format('HH:mm ZZ'); //=> '03:00 -04:00'  (gap skipped)
 * dt.add({ days: 1 }).format('HH:mm ZZ');  //=> '01:30 -04:00'  (clock kept)
 */
export default class DateTime {
  private readonly ms: number;
  private readonly zone: string;
  private readonly fields: CivilFields;

  /**
   * @param input An ISO-8601 string, epoch milliseconds, a `Date`, another
   *   `DateTime`, or a wall-clock fields object. Omit it for the current time.
   * @param options `timeZone` defaults to `'UTC'`; `disambiguation` controls
   *   how a DST gap or overlap is resolved and defaults to `'compatible'`.
   *
   * @throws {RangeError} On an unparseable string, an out-of-range field or an
   *   unknown time zone.
   * @throws {TypeError} On an unsupported input type.
   */
  constructor(
    input?: string | number | Date | DateTime | DateTimeFields,
    options: DateTimeOptions = {},
  ) {
    const disambiguation = options.disambiguation ?? 'compatible';
    let zone = options.timeZone;
    let epochMs: number;

    if (input === undefined) {
      epochMs = Date.now();
    } else if (typeof input === 'number') {
      if (!Number.isFinite(input)) {
        throw new RangeError(
          `The epoch milliseconds must be a finite number. Received: ${input}`,
        );
      }

      epochMs = Math.trunc(input);
    } else if (input instanceof Date) {
      epochMs = input.getTime();

      if (Number.isNaN(epochMs)) {
        throw new RangeError('The Date is invalid.');
      }
    } else if (input instanceof DateTime) {
      epochMs = input.ms;
      zone = zone ?? input.zone;
    } else if (typeof input === 'string') {
      const parsed = parseISO(input);

      zone = zone ?? parsed.zoneId ?? 'UTC';
      assertTimeZone(zone);

      if (parsed.offsetMs !== null) {
        // An explicit offset fixes the instant outright, so no zone rules apply.
        const fields = normalize(parsed.fields);

        epochMs =
          utcFromParts(
            fields.year,
            fields.month,
            fields.day,
            fields.hour,
            fields.minute,
            fields.second,
            fields.millisecond,
          ) - parsed.offsetMs;
      } else {
        epochMs = fromCivil(
          normalize(parsed.fields),
          parsed.zoneId ?? zone,
          disambiguation,
        );
      }
    } else if (typeof input === 'object' && input !== null) {
      zone = zone ?? 'UTC';
      assertTimeZone(zone);

      epochMs = fromCivil(resolveFields(input), zone, disambiguation);
    } else {
      throw new TypeError(
        'The input must be a string, number, Date, DateTime or fields object.',
      );
    }

    this.zone = zone ?? 'UTC';
    assertTimeZone(this.zone);

    this.ms = epochMs;
    this.fields = toCivil(epochMs, this.zone);

    Object.freeze(this);
  }

  /** The current time, in `timeZone` or UTC. */
  static now(timeZone?: string): DateTime {
    return new DateTime(Date.now(), { timeZone });
  }

  /**
   * Reads a string written in the pattern `format` takes.
   *
   * It is strict: the whole string has to match, `dd` and `MM` need two digits,
   * and an impossible date throws rather than rolling over. The pattern must
   * include a year; a month, day or time it leaves out is the first one. `yy`
   * reads 69–99 as the 1900s and 00–68 as the 2000s.
   *
   * An offset (`ZZ`) fixes the instant and a zone (`zzz`) sets the time zone,
   * just as in an ISO string. The `Q`, `DDD` and `ww` tokens cannot be read.
   *
   * @throws {RangeError} When the string does not match, or the pattern cannot
   *   be used to parse.
   * @throws {TypeError} When either argument is not a string.
   */
  static parse(
    input: string,
    pattern: string,
    options: DateTimeParseOptions = {},
  ): DateTime {
    if (typeof input !== 'string' || typeof pattern !== 'string') {
      throw new TypeError('The input and pattern must be strings.');
    }

    const { locale, disambiguation } = options;
    const { fields, offsetMs, zoneId } = parsePattern(input, pattern, locale);
    const zone = options.timeZone ?? zoneId ?? 'UTC';

    if (offsetMs !== null) {
      const utc = new DateTime(fields);

      return new DateTime(utc.ms - offsetMs, { timeZone: zone });
    }

    const local = new DateTime(fields, {
      timeZone: zoneId ?? zone,
      disambiguation,
    });

    return local.zone === zone ? local : local.withTimeZone(zone);
  }

  /** Orders two instances. Suitable as an `Array.prototype.sort` comparator. */
  static compare(a: DateTime, b: DateTime): -1 | 0 | 1 {
    return a.compare(b);
  }

  /** Whether this runtime provides Temporal, and so the Temporal backend. */
  static get hasTemporal(): boolean {
    return hasTemporal();
  }

  /**
   * Pins the civil backend, or restores automatic selection with `null`.
   *
   * @internal Test-only, so the suite can run the same assertions against both
   *   backends and assert they agree. It has to hang off the class rather than
   *   live in a module the specs import directly: the cross-runtime harness
   *   rewrites only the package barrel to `dist`, so a deep import would load a
   *   second copy of the module and the switch would silently do nothing.
   */
  static _setBackend(backend: 'temporal' | 'intl' | null): void {
    setCivilBackend(backend);
  }

  /** @internal Test-only. The backend currently in use. */
  static _backend(): 'temporal' | 'intl' {
    return civilBackend();
  }

  /**
   * Converts from a `Temporal.ZonedDateTime` or `Temporal.Instant`.
   *
   * @throws {Error} On a runtime without Temporal.
   */
  static fromTemporal(value: {
    epochMilliseconds: number;
    timeZoneId?: string;
    timeZone?: unknown;
  }): DateTime {
    getTemporal();

    if (typeof value?.epochMilliseconds !== 'number') {
      throw new TypeError(
        'The value must be a Temporal.ZonedDateTime or Temporal.Instant.',
      );
    }

    // Older revisions of the proposal — still what Node.js 24/25 ship behind
    // `--harmony-temporal` — expose the zone as a `timeZone` object rather than
    // a `timeZoneId` string. Reading only `timeZoneId` there would silently
    // drop the zone and fall back to UTC. A `Temporal.Instant` has neither.
    const zone =
      value.timeZoneId ??
      (value.timeZone === undefined || value.timeZone === null
        ? undefined
        : String(value.timeZone));

    return new DateTime(value.epochMilliseconds, {
      timeZone: zone ?? 'UTC',
    });
  }

  get year(): number {
    return this.fields.year;
  }

  /** The month, 1 (January) to 12 (December). */
  get month(): number {
    return this.fields.month;
  }

  /** The quarter of the year, 1–4. */
  get quarter(): number {
    return Math.ceil(this.fields.month / 3);
  }

  get day(): number {
    return this.fields.day;
  }

  get hour(): number {
    return this.fields.hour;
  }

  get minute(): number {
    return this.fields.minute;
  }

  get second(): number {
    return this.fields.second;
  }

  get millisecond(): number {
    return this.fields.millisecond;
  }

  /** 1 (Monday) to 7 (Sunday), per ISO-8601. */
  get dayOfWeek(): number {
    return this.fields.dayOfWeek;
  }

  /** The 1-based ordinal within the year, 1 to 366. */
  get dayOfYear(): number {
    return dayOfYear(this.fields.year, this.fields.month, this.fields.day);
  }

  /** The ISO-8601 week number, 1 to 53. */
  get weekOfYear(): number {
    return isoWeek(this.fields.year, this.fields.month, this.fields.day).week;
  }

  /**
   * The ISO-8601 week-numbering year, which can differ from `year` at the
   * boundaries: 2027-01-01 falls in week 53 of week-year 2026.
   */
  get weekYear(): number {
    return isoWeek(this.fields.year, this.fields.month, this.fields.day)
      .weekYear;
  }

  get daysInMonth(): number {
    return daysInMonth(this.fields.year, this.fields.month);
  }

  get daysInYear(): number {
    return isLeapYear(this.fields.year) ? 366 : 365;
  }

  get inLeapYear(): boolean {
    return isLeapYear(this.fields.year);
  }

  /** The IANA time zone id. */
  get timeZone(): string {
    return this.zone;
  }

  /** The UTC offset in force at this instant, as `'+05:30'`. */
  get offset(): string {
    const sign = this.fields.offsetMs < 0 ? '-' : '+';
    const total = Math.abs(this.fields.offsetMs) / 60_000;
    const hours = String(Math.floor(total / 60)).padStart(2, '0');
    const minutes = String(Math.round(total % 60)).padStart(2, '0');

    return `${sign}${hours}:${minutes}`;
  }

  /** The UTC offset in force at this instant, in milliseconds. */
  get offsetMs(): number {
    return this.fields.offsetMs;
  }

  get epochMs(): number {
    return this.ms;
  }

  /**
   * Steps from `start` towards `end`, which is left out unless `inclusiveEnd`
   * is set.
   *
   * Every value is measured from `start` rather than from the one before it, so
   * monthly steps from 31 January give 28 February and then 31 March. Values are
   * produced one at a time. There are none when `end` is not ahead of `start` in
   * the direction of the step.
   *
   * @throws {TypeError} When either bound is not a `DateTime`.
   * @throws {RangeError} When the step does not move.
   */
  static range(
    start: DateTime,
    end: DateTime,
    options: DateTimeRangeOptions = {},
  ): Generator<DateTime> {
    if (!(start instanceof DateTime) || !(end instanceof DateTime)) {
      throw new TypeError('The start and end must be DateTime values.');
    }

    const { step = { days: 1 }, inclusiveEnd = false } = options;
    // Eagerly, so a step that is zero or invalid throws here.
    const direction = start.add(step).compare(start);

    if (direction === 0) {
      throw new RangeError('The step must not be zero.');
    }

    return DateTime.steps(start, end, step, direction, inclusiveEnd);
  }

  private static *steps(
    start: DateTime,
    end: DateTime,
    step: DateTimeShift,
    direction: -1 | 1,
    inclusiveEnd: boolean,
  ): Generator<DateTime> {
    let current = start;

    for (let count = 1; ; count++) {
      const left = end.compare(current) * direction;

      if (left < 0 || (left === 0 && !inclusiveEnd)) {
        return;
      }

      yield current;

      const shift: DateTimeShift = {};

      for (const key of SHIFT_KEYS) {
        shift[key] = (step[key] ?? 0) * count;
      }

      const next = start.add(shift);

      // Units of opposite sign can cancel out along the way.
      if (next.compare(current) !== direction) {
        throw new RangeError('The step must always move in one direction.');
      }

      current = next;
    }
  }

  /**
   * Adds a duration.
   *
   * Calendar units (`years`, `quarters`, `months`, `weeks`, `days`) move the wall clock:
   * adding a day across a DST boundary keeps the same local time and so may
   * advance 23 or 25 real hours. Exact units (`hours` and below) move the
   * instant and always advance exactly as much as asked. Month arithmetic
   * clamps, so 31 January plus one month is 28 or 29 February.
   *
   * When both kinds are present the calendar units apply first.
   */
  add(duration: DateTimeShift): DateTime {
    const {
      years = 0,
      quarters = 0,
      months = 0,
      weeks = 0,
      days = 0,
      hours = 0,
      minutes = 0,
      seconds = 0,
      milliseconds = 0,
    } = duration;

    for (const [name, value] of Object.entries({
      years,
      quarters,
      months,
      weeks,
      days,
    })) {
      if (!Number.isInteger(value)) {
        throw new RangeError(`The ${name} must be an integer.`);
      }
    }

    let epochMs = this.ms;

    if (years || quarters || months || weeks || days) {
      const civil = this.fields;
      const total =
        (civil.year + years) * 12 + (civil.month - 1) + quarters * 3 + months;

      let year = Math.floor(total / 12);
      let month = total - year * 12 + 1;
      let day = Math.min(civil.day, daysInMonth(year, month));

      if (weeks || days) {
        const shifted =
          utcFromParts(year, month, day) + (weeks * 7 + days) * 86_400_000;
        const date = new Date(shifted);

        year = date.getUTCFullYear();
        month = date.getUTCMonth() + 1;
        day = date.getUTCDate();
      }

      epochMs = fromCivil(
        {
          year,
          month,
          day,
          hour: civil.hour,
          minute: civil.minute,
          second: civil.second,
          millisecond: civil.millisecond,
        },
        this.zone,
        'compatible',
      );
    }

    epochMs +=
      hours * MS.hour +
      minutes * MS.minute +
      seconds * MS.second +
      milliseconds;

    return new DateTime(epochMs, { timeZone: this.zone });
  }

  /** Subtracts a duration. Equivalent to `add` with every value negated. */
  subtract(duration: DateTimeShift): DateTime {
    const negated: DateTimeShift = {};

    // Read the known units rather than whatever own keys the argument happens
    // to carry: a `Duration` is accepted here too, and reading its keys off the
    // instance would silently negate nothing the moment any of them moved to
    // the prototype.
    for (const key of SHIFT_KEYS) {
      const value = duration[key];

      if (value !== undefined) {
        negated[key] = -value;
      }
    }

    return this.add(negated);
  }

  /**
   * Replaces wall-clock fields, keeping the time zone.
   *
   * The day clamps to the length of the resulting month.
   */
  with(fields: Partial<DateTimeFields>): DateTime {
    return new DateTime(
      {
        year: fields.year ?? this.fields.year,
        month: fields.month ?? this.fields.month,
        day: fields.day ?? this.fields.day,
        hour: fields.hour ?? this.fields.hour,
        minute: fields.minute ?? this.fields.minute,
        second: fields.second ?? this.fields.second,
        millisecond: fields.millisecond ?? this.fields.millisecond,
      },
      { timeZone: this.zone },
    );
  }

  /**
   * Reinterprets the same instant in another zone. The wall clock changes; the
   * moment in time does not. Use `with` for the opposite.
   */
  withTimeZone(timeZone: string): DateTime {
    return new DateTime(this.ms, { timeZone });
  }

  /**
   * Truncates to the start of a unit. Weeks start on Monday unless
   * `weekStartsOn` says otherwise.
   */
  startOf(unit: DateTimePeriod, options: WeekOptions = {}): DateTime {
    assertPeriod(unit);

    const { weekStartsOn = 1 } = options;

    if (
      !Number.isInteger(weekStartsOn) ||
      weekStartsOn < 1 ||
      weekStartsOn > 7
    ) {
      throw new RangeError(
        `The weekStartsOn option must be an integer from 1 (Monday) to 7 (Sunday). Received: ${weekStartsOn}`,
      );
    }

    const civil = this.fields;
    const fields: Required<DateTimeFields> = {
      year: civil.year,
      month: civil.month,
      day: civil.day,
      hour: civil.hour,
      minute: civil.minute,
      second: civil.second,
      millisecond: civil.millisecond,
    };

    switch (unit) {
      case 'millisecond':
        return this;
      // Measured back from the instant rather than rebuilt from the wall clock,
      // which reads the same twice in an hour repeated by a DST change.
      case 'hour':
      case 'minute':
      case 'second': {
        const past =
          (unit === 'hour' ? civil.minute * MS.minute : 0) +
          (unit === 'second' ? 0 : civil.second * MS.second) +
          civil.millisecond;

        return new DateTime(this.ms - past, { timeZone: this.zone });
      }
      case 'year':
        fields.month = 1;
        fields.day = 1;
        break;
      case 'quarter':
        fields.month = (this.quarter - 1) * 3 + 1;
        fields.day = 1;
        break;
      case 'month':
        fields.day = 1;
        break;
      case 'week': {
        const start =
          utcFromParts(civil.year, civil.month, civil.day) -
          ((civil.dayOfWeek - weekStartsOn + 7) % 7) * 86_400_000;
        const date = new Date(start);

        fields.year = date.getUTCFullYear();
        fields.month = date.getUTCMonth() + 1;
        fields.day = date.getUTCDate();
        break;
      }
    }

    fields.hour = 0;
    fields.minute = 0;
    fields.second = 0;
    fields.millisecond = 0;

    return new DateTime(fields, { timeZone: this.zone });
  }

  /**
   * The last representable millisecond of a unit, so `endOf('day')` is
   * `23:59:59.999` rather than the following midnight.
   */
  endOf(unit: DateTimePeriod, options: WeekOptions = {}): DateTime {
    assertPeriod(unit);

    if (unit === 'millisecond') {
      return this;
    }

    const next = this.startOf(unit, options).add(shiftOf(unit, 1));

    return new DateTime(next.ms - 1, { timeZone: this.zone });
  }

  /**
   * The signed difference `this − other`, expressed in `unit`.
   *
   * Calendar units (`year`, `quarter`, `month`, `week`, `day`) count whole units,
   * truncated toward zero and aware of month lengths and DST: 31 January to 31
   * March is exactly 2 months. Exact units (`hour` and below) return elapsed
   * real time and may be fractional.
   */
  diff(other: DateTime, unit: DateTimePeriod): number {
    assertPeriod(unit);

    if (!(other instanceof DateTime)) {
      throw new TypeError('The other value must be a DateTime.');
    }

    const exact = MS[unit];

    if (exact !== undefined) {
      return (this.ms - other.ms) / exact;
    }

    return this.wholeDiff(other, unit);
  }

  private wholeDiff(other: DateTime, unit: DateTimePeriod): number {
    if (this.ms === other.ms) {
      return 0;
    }

    const sign = this.ms > other.ms ? 1 : -1;
    const reach = (count: number) => other.add(shiftOf(unit, count)).ms;

    let n = this.estimate(other, unit);

    if (n * sign < 0) {
      n = 0;
    }

    // The estimate ignores time of day and month lengths, so correct it: pull
    // back while it overshoots, then push out while another whole unit fits.
    while (n !== 0 && sign * (reach(n) - this.ms) > 0) {
      n -= sign;
    }

    while (sign * (reach(n + sign) - this.ms) <= 0) {
      n += sign;
    }

    return n;
  }

  private estimate(other: DateTime, unit: DateTimePeriod): number {
    const a = this.fields;
    const b = other.fields;

    if (unit === 'year') {
      return a.year - b.year;
    }

    const months = (a.year - b.year) * 12 + (a.month - b.month);

    if (unit === 'month') {
      return months;
    }

    if (unit === 'quarter') {
      return Math.trunc(months / 3);
    }

    const days = Math.round(
      (utcFromParts(a.year, a.month, a.day) -
        utcFromParts(b.year, b.month, b.day)) /
        86_400_000,
    );

    return unit === 'week' ? Math.trunc(days / 7) : days;
  }

  /** Orders by instant, ignoring time zone. */
  compare(other: DateTime): -1 | 0 | 1 {
    if (!(other instanceof DateTime)) {
      throw new TypeError('The other value must be a DateTime.');
    }

    if (this.ms === other.ms) {
      return 0;
    }

    return this.ms < other.ms ? -1 : 1;
  }

  /**
   * Whether both the instant **and** the time zone match. For instant-only
   * equality across zones use `compare(other) === 0`.
   */
  equals(other: DateTime): boolean {
    return (
      other instanceof DateTime &&
      this.ms === other.ms &&
      this.zone === other.zone
    );
  }

  /**
   * Whether both fall in the same year, month, day or other unit, going by this
   * instance's time zone. `isSame(other, 'month')` compares the year too.
   */
  isSame(
    other: DateTime,
    unit: DateTimePeriod,
    options: WeekOptions = {},
  ): boolean {
    if (!(other instanceof DateTime)) {
      throw new TypeError('The other value must be a DateTime.');
    }

    return (
      this.startOf(unit, options).ms ===
      other.withTimeZone(this.zone).startOf(unit, options).ms
    );
  }

  isBefore(other: DateTime): boolean {
    return this.compare(other) === -1;
  }

  isAfter(other: DateTime): boolean {
    return this.compare(other) === 1;
  }

  /** Inclusive of both bounds, whichever order they are given in. */
  isBetween(start: DateTime, end: DateTime): boolean {
    const from = Math.min(start.ms, end.ms);
    const to = Math.max(start.ms, end.ms);

    return this.ms >= from && this.ms <= to;
  }

  /**
   * Renders against a token pattern. Text in single quotes is literal.
   *
   * | | | | |
   * |---|---|---|---|
   * | `yyyy` `yy` | year | `HH` `H` | hour, 0–23 |
   * | `MMMM` `MMM` `MM` `M` | month | `hh` `h` | hour, 1–12 |
   * | `dd` `d` | day | `mm` `m` | minute |
   * | `EEEE` `EEE` | weekday | `ss` `s` | second |
   * | `DDD` | day of year | `SSS` | millisecond |
   * | `ww` | ISO week | `a` | AM/PM |
   * | `Q` | quarter, 1–4 | | |
   * | `zzz` | zone id | `ZZ` `Z` | offset |
   *
   * Only month and weekday names depend on `locale`; everything else is
   * locale-independent, so patterns are safe for filenames and log lines.
   */
  format(pattern: string, locale?: string): string {
    if (typeof pattern !== 'string') {
      throw new TypeError('The pattern must be a string.');
    }

    return formatTokens(pattern, this.fields, this.zone, locale);
  }

  /** Localised output, delegated to `Intl.DateTimeFormat`. */
  toLocaleString(
    locale?: string,
    options: Intl.DateTimeFormatOptions = {},
  ): string {
    // Any explicit component request replaces the defaults, since Intl throws
    // when dateStyle/timeStyle are mixed with individual components.
    const requested = Object.keys(options).some(
      (key) => key !== 'timeZone' && key !== 'hour12' && key !== 'hourCycle',
    );

    return new Intl.DateTimeFormat(locale, {
      ...(requested ? {} : { dateStyle: 'medium', timeStyle: 'medium' }),
      ...options,
      timeZone: options.timeZone ?? this.zone,
    }).format(new Date(this.ms));
  }

  /**
   * How far away this is, in words: `3 months ago`, `in 2 days`.
   *
   * It uses the largest unit with a whole step in it and drops the rest, so 23
   * months is `1 year ago`. Weeks and quarters are used only when named in
   * `unit`. Without `Intl.RelativeTimeFormat` the text is English.
   *
   * With `numeric: 'auto'` the locale may use a word such as `yesterday`. That
   * goes by the calendar, in this instance's time zone, and is used only where
   * it is true: 47 hours ago can be `1 day ago` without having been yesterday.
   */
  toRelative(locale?: string, options: DateTimeRelativeOptions = {}): string {
    const { relativeTo = DateTime.now(), unit, ...intl } = options;

    if (!(relativeTo instanceof DateTime)) {
      throw new TypeError('The relativeTo option must be a DateTime.');
    }

    if ((unit as DateTimePeriod) === 'millisecond') {
      throw new RangeError('The unit must be a second or longer.');
    }

    const from = relativeTo.withTimeZone(this.zone);
    const whole = (candidate: DateTimePeriod) =>
      Math.trunc(this.diff(from, candidate));
    const chosen =
      unit ??
      RELATIVE_UNITS.find((candidate) => whole(candidate) !== 0) ??
      'second';

    let value = whole(chosen);

    if (intl.numeric === 'auto' && MS[chosen] === undefined) {
      const steps = this.startOf(chosen).diff(from.startOf(chosen), chosen);

      if (unit !== undefined) {
        value = steps;
      } else if (steps !== value) {
        intl.numeric = 'always';
      }
    }

    // Adding zero turns the `-0` that truncating can leave into `0`.
    value += 0;

    return (
      relativeFormatter(locale, intl)?.format(value, chosen) ??
      englishRelative(value, chosen)
    );
  }

  /**
   * The full ISO-8601 form, including the offset and a Temporal-style zone
   * suffix: `2026-07-29T14:30:15.250+05:30[Asia/Kolkata]`. Round-trips through
   * the constructor exactly.
   */
  toISOString(): string {
    const { year } = this.fields;
    const rest = this.format("MM-dd'T'HH:mm:ss.SSSZZ");
    const prefix =
      year < 0 || year > 9999
        ? `${year < 0 ? '-' : '+'}${String(Math.abs(year)).padStart(6, '0')}`
        : String(year).padStart(4, '0');

    return `${prefix}-${rest}[${this.zone}]`;
  }

  /** A `Date` at the same instant. Time zone and sub-millisecond data are lost. */
  toDate(): Date {
    return new Date(this.ms);
  }

  /** Makes `JSON.stringify` emit the round-trippable ISO form. */
  toJSON(): string {
    return this.toISOString();
  }

  toString(): string {
    return this.toISOString();
  }

  /** The epoch milliseconds, so `<` and `>` order instances directly. */
  valueOf(): number {
    return this.ms;
  }

  /**
   * Converts to a `Temporal.ZonedDateTime` at the same instant and zone.
   *
   * @throws {Error} On a runtime without Temporal.
   */
  toTemporal(): unknown {
    const instant = getTemporal().Instant.fromEpochMilliseconds(this.ms) as {
      toZonedDateTimeISO(timeZone: string): unknown;
    };

    return instant.toZonedDateTimeISO(this.zone);
  }
}
