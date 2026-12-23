import { describe, expect, test } from 'runtime:test';

import { naturalCompare } from '../../src';

// LLRT ships no `Intl.Collator`; there the function says so.
const supported = typeof globalThis.Intl?.Collator === 'function';
const sorted = (items: string[]) =>
  [...items].sort((a, b) => naturalCompare(a, b));

describe('naturalCompare', () => {
  if (!supported) {
    test('throws without Intl.Collator', () => {
      expect(() => naturalCompare('a', 'b')).toThrow('Intl.Collator');
    });
    return;
  }

  test('orders digit runs as numbers', () => {
    expect(sorted(['file10', 'file2', 'file1'])).toEqual([
      'file1',
      'file2',
      'file10',
    ]);
    expect(sorted(['v1.10.2', 'v1.9.10', 'v1.9.2'])).toEqual([
      'v1.9.2',
      'v1.9.10',
      'v1.10.2',
    ]);
    expect(
      naturalCompare('a99999999999999999999', 'a100000000000000000000'),
    ).toBe(-1);
  });

  test('returns -1, 0 or 1 and orders accented letters by alphabet', () => {
    expect(naturalCompare('a', 'a')).toBe(0);
    expect(naturalCompare('b', 'a')).toBe(1);
    expect(sorted(['z', 'é', 'e', 'f'])).toEqual(['e', 'é', 'f', 'z']);
  });

  test('follows the locale', () => {
    expect(naturalCompare('ä', 'z')).toBe(-1);
    expect(naturalCompare('ä', 'z', { locale: 'sv' })).toBe(1);
    expect(() => naturalCompare('a', 'b', { locale: '!' })).toThrow(RangeError);
  });
});
