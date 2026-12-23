import { describe, expect, test } from 'runtime:test';

import { formatBytes, parseBytes } from '../../src';

describe('parseBytes', () => {
  test('reads decimal and binary units', () => {
    const cases: [string, number][] = [
      ['0', 0],
      ['512', 512],
      ['512B', 512],
      ['1 KB', 1000],
      ['1 KiB', 1024],
      ['10 mb', 10_000_000],
      ['1.5 kib', 1536],
      ['.5KB', 500],
      ['  2 GiB ', 2 * 1024 ** 3],
      ['-1 KiB', -1024],
      ['+1 TB', 1e12],
      ['0.4 B', 0],
      ['-0.4 B', 0],
    ];
    for (const [input, expected] of cases) {
      expect(parseBytes(input)).toBe(expected);
    }
  });

  test('reverses formatBytes', () => {
    for (const bytes of [0, 1023, 1024, 1536, -2048, 5 * 1024 ** 5]) {
      expect(parseBytes(formatBytes(bytes))).toBe(bytes);
    }
    expect(parseBytes(formatBytes(2_500_000, { binary: false }))).toBe(
      2_500_000,
    );
  });

  test('throws on anything else', () => {
    for (const bad of [
      '',
      'MB',
      '1 XB',
      '1 M',
      '1.',
      '1e3',
      '1 2 KB',
      '1,000 B',
      'Infinity',
      '9'.repeat(400),
      5 as any,
      null as any,
    ]) {
      expect(() => parseBytes(bad)).toThrow('Invalid byte size');
    }
  });

  test('takes linear time on hostile input', () => {
    const start = performance.now();
    for (const chunk of ['1', ' ', 'k', '1 ']) {
      expect(() => parseBytes(`1${chunk.repeat(100_000)}!`)).toThrow();
    }
    expect(performance.now() - start).toBeLessThan(500);
  });
});
