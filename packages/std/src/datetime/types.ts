import type DateTime from './DateTime';

/** The units `DateTime` can be truncated to, advanced by and compared in. */
export type DateTimeUnit =
  | 'year'
  | 'month'
  | 'week'
  | 'day'
  | 'hour'
  | 'minute'
  | 'second'
  | 'millisecond';

/** The spans of the calendar `DateTime` can truncate to and count in. */
export type DateTimePeriod = DateTimeUnit | 'quarter';

/**
 * How to resolve a wall-clock time that a DST transition made ambiguous or
 * non-existent.
 *
 * - `compatible` — a gap resolves forward, an overlap takes the earlier offset.
 * - `earlier` / `later` — always take that side of the transition.
 * - `reject` — throw a `RangeError`.
 */
export type Disambiguation = 'compatible' | 'earlier' | 'later' | 'reject';

/** A wall-clock reading, with a 1-based month and day. */
export interface DateTimeFields {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
  second?: number;
  millisecond?: number;
}

/** A shift in calendar and/or exact units. Values may be negative. */
export interface DurationLike {
  years?: number;
  months?: number;
  weeks?: number;
  days?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
  milliseconds?: number;
}

/** A shift for `DateTime.add` and `subtract`, which also know quarters. */
export interface DateTimeShift extends DurationLike {
  /** Three months each. */
  quarters?: number;
}

export interface DateTimeOptions {
  /** IANA time zone id. Defaults to `'UTC'`. */
  timeZone?: string;
  /** Defaults to `'compatible'`. */
  disambiguation?: Disambiguation;
}

/** Options for `DateTime.parse`. */
export interface DateTimeParseOptions extends DateTimeOptions {
  /** The language of month and weekday names. Defaults to the runtime's. */
  locale?: string;
}

/**
 * Where to anchor a duration that carries calendar units.
 *
 * A year, month, week or day has no fixed length, so converting or comparing
 * one needs a point on the calendar to measure from. Durations made only of
 * hours and below never need this.
 */
export interface RelativeToOptions {
  relativeTo?: DateTime;
}

/** Which day a week begins on. */
export interface WeekOptions {
  /** 1 = Monday … 7 = Sunday, as in `dayOfWeek`. Defaults to `1`. */
  weekStartsOn?: number;
}

/** Options for `DateTime.toRelative`, along with those of `Intl`. */
export interface DateTimeRelativeOptions
  extends Intl.RelativeTimeFormatOptions {
  /** The point to measure from. Defaults to now. */
  relativeTo?: DateTime;
  /** The unit to use. Defaults to the largest one with a whole step in it. */
  unit?: Exclude<DateTimePeriod, 'millisecond'>;
}

/** Options for `DateTime.range`. */
export interface DateTimeRangeOptions {
  /** How far apart the values are. Defaults to one day. Negative to go back. */
  step?: DateTimeShift;
  /** Include `end` itself when a step lands on it. Defaults to `false`. */
  inclusiveEnd?: boolean;
}

/** Options for `Duration.between`. */
export interface DurationBetweenOptions {
  /** The coarsest unit to express the result in. Defaults to `'day'`. */
  largestUnit?: DateTimeUnit;
}

/**
 * How to resolve a value that falls between two whole units.
 *
 * - `trunc` — toward zero.
 * - `floor` / `ceil` — toward negative / positive infinity.
 * - `halfExpand` — to the nearest, with a half going away from zero.
 */
export type RoundingMode = 'trunc' | 'floor' | 'ceil' | 'halfExpand';

/** Options for `Duration.round`. */
export interface DurationRoundOptions extends RelativeToOptions {
  /** The finest unit to keep. Defaults to `'millisecond'`. */
  smallestUnit?: DateTimeUnit;
  /** The coarsest unit to express the result in. Defaults to the coarsest the
   * duration already uses, so rounding does not invent larger units. */
  largestUnit?: DateTimeUnit;
  /** Defaults to `'halfExpand'`. */
  roundingMode?: RoundingMode;
}

/**
 * A fully resolved wall-clock reading in a specific zone, plus the offset that
 * was in force at that instant. This is the value both civil backends produce.
 */
export interface CivilFields {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
  /** Offset from UTC in milliseconds, e.g. `19800000` for `+05:30`. */
  offsetMs: number;
  /** 1 = Monday … 7 = Sunday, per ISO-8601. */
  dayOfWeek: number;
}
