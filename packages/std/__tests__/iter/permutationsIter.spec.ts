import { describe, expect, test } from 'runtime:test';

import { permutationsIter } from '../../src';

const join = (rows: Iterable<string[]>) => [...rows].map((row) => row.join(''));

describe('permutationsIter', () => {
  test('arranges in order', () => {
    expect(join(permutationsIter('abc'))).toEqual(
      'abc acb bac bca cab cba'.split(' '),
    );
    expect(join(permutationsIter('abc', 2))).toEqual(
      'ab ac ba bc ca cb'.split(' '),
    );
    expect(join(permutationsIter('abc', 1))).toEqual(['a', 'b', 'c']);
    expect([...permutationsIter('abc', 0)]).toEqual([[]]);
    expect([...permutationsIter([])]).toEqual([[]]);
    expect([...permutationsIter('abc', 4)]).toEqual([]);
    const all = join(permutationsIter('abcdef'));
    expect(new Set(all).size).toBe(720);
  });

  test('rejects a bad size at the call', () => {
    for (const size of [-1, 1.5, Number.NaN]) {
      expect(() => permutationsIter('abc', size)).toThrow(RangeError);
    }
  });
});
