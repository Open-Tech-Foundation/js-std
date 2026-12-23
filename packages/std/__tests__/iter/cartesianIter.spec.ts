import { describe, expect, test } from 'runtime:test';

import { cartesianIter } from '../../src';

describe('cartesianIter', () => {
  test('takes one from each, the last turning fastest', () => {
    expect([...cartesianIter(['S', 'M'], [1, 2], new Set([true]))]).toEqual([
      ['S', 1, true],
      ['S', 2, true],
      ['M', 1, true],
      ['M', 2, true],
    ]);
    expect([...cartesianIter([1, 2], [])]).toEqual([]);
    expect([...cartesianIter()]).toEqual([[]]);
  });
});
