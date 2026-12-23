import { describe, expect, test } from 'runtime:test';

import { combinationsIter, takeIter } from '../../src';

const join = (rows: Iterable<string[]>) => [...rows].map((row) => row.join(''));

describe('combinationsIter', () => {
  test('chooses in order', () => {
    expect(join(combinationsIter('abcd', 2))).toEqual(
      'ab ac ad bc bd cd'.split(' '),
    );
    expect(join(combinationsIter('abc', 3))).toEqual(['abc']);
    expect([...combinationsIter('abc', 0)]).toEqual([[]]);
    expect([...combinationsIter('abc', 4)]).toEqual([]);
    expect([...combinationsIter([], 0)]).toEqual([[]]);
    expect([...combinationsIter(Array(10).fill(0), 4)]).toHaveLength(210);
  });

  test('is lazy and gives a fresh array each time', () => {
    const items = Array.from({ length: 40 }, (_, i) => i);
    const [a, b] = [...takeIter(combinationsIter(items, 20), 2)];
    expect(a).not.toBe(b);
    expect(a[19]).toBe(19);
    expect(b[19]).toBe(20);
  });

  test('rejects a bad size at the call', () => {
    for (const size of [-1, 1.5, Number.NaN]) {
      expect(() => combinationsIter('abc', size)).toThrow(RangeError);
    }
  });
});
