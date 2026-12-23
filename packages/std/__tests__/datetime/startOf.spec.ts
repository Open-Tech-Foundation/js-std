import { describe, expect, test } from 'runtime:test';

import { DateTime } from '../../src';

const backends = DateTime.hasTemporal
  ? (['intl', 'temporal'] as const)
  : (['intl'] as const);

for (const backend of backends) {
  const pinned = (name: string, fn: () => void) =>
    test(`${name} (${backend})`, () => {
      DateTime._setBackend(backend);
      try {
        fn();
      } finally {
        DateTime._setBackend(null);
      }
    });

  describe('DateTime.startOf in a repeated hour', () => {
    // New York goes back from 02:00 to 01:00 on 1 November 2026.
    const at = (disambiguation: 'earlier' | 'later') =>
      new DateTime('2026-11-01T01:30:15.250', {
        timeZone: 'America/New_York',
        disambiguation,
      });

    pinned('stays in the same pass through the hour', () => {
      for (const which of ['earlier', 'later'] as const) {
        const dt = at(which);
        expect(dt.startOf('hour').epochMs).toBe(dt.epochMs - 1_815_250);
        expect(dt.startOf('minute').epochMs).toBe(dt.epochMs - 15_250);
        expect(dt.startOf('second').epochMs).toBe(dt.epochMs - 250);
        expect(dt.endOf('hour').epochMs).toBe(dt.epochMs + 1_784_749);
      }
    });

    pinned('still truncates in a zone with a half-hour offset', () => {
      const dt = new DateTime('2026-07-29T14:42:15', {
        timeZone: 'Asia/Kolkata',
      });
      expect(dt.startOf('hour').format('HH:mm:ss')).toBe('14:00:00');
    });
  });
}
