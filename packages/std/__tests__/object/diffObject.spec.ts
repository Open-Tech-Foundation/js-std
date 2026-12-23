import { describe, expect, test } from 'runtime:test';

import { clone, diffObject, isEqual, set, unset } from '../../src';

describe('diffObject', () => {
  test('reports adds, removes and changes with their paths', () => {
    expect(
      diffObject({ a: 1, b: { c: 2, x: 0 } }, { a: 1, b: { c: 3 }, d: 4 }),
    ).toEqual([
      { type: 'change', path: ['b', 'c'], from: 2, to: 3 },
      { type: 'remove', path: ['b', 'x'], from: 0 },
      { type: 'add', path: ['d'], to: 4 },
    ]);
  });

  test('compares arrays by position, with numeric indexes', () => {
    expect(diffObject({ l: [1, { a: 1 }] }, { l: [1, { a: 2 }, 3] })).toEqual([
      { type: 'change', path: ['l', 1, 'a'], from: 1, to: 2 },
      { type: 'add', path: ['l', 2], to: 3 },
    ]);
    // An object keyed by digits keeps its string keys.
    expect(diffObject({ 1: 'a' }, { 1: 'b' })[0].path).toEqual(['1']);
  });

  test('is empty exactly when isEqual agrees', () => {
    const sym = Symbol('s');
    const pairs: [unknown, unknown][] = [
      [{ a: undefined }, {}],
      [{ a: Number.NaN }, { a: Number.NaN }],
      [{ a: 0 }, { a: -0 }],
      [new Date(1), new Date(1)],
      [new Date(1), new Date(2)],
      [new Map([[1, { a: 1 }]]), new Map([[1, { a: 1 }]])],
      [new Map([[1, { a: 1 }]]), new Map([[1, { a: 2 }]])],
      [{ [sym]: 1 }, { [sym]: 2 }],
      [{ [sym]: 1 }, { [sym]: 1 }],
      [[1], { 0: 1 }],
      [new Array(2), new Array(3)],
      [new Array(1), [undefined]],
      [null, {}],
      [1, 1],
    ];
    for (const [a, b] of pairs) {
      expect(diffObject(a, b).length === 0).toBe(isEqual(a, b));
    }
  });

  test('the root itself can change', () => {
    expect(diffObject(1, 2)).toEqual([
      { type: 'change', path: [], from: 1, to: 2 },
    ]);
    expect(diffObject(null, undefined)).toHaveLength(1);
  });

  test('the paths can be replayed with set and unset', () => {
    const before = { a: { 'x.y': 1, gone: 1 }, list: [1, 2] };
    const after = { a: { 'x.y': 2 }, list: [1, 5, 6], n: null };
    const copy = clone(before);
    for (const change of diffObject(before, after)) {
      if (change.type === 'remove') unset(copy, change.path as any);
      else set(copy, change.path as any, { value: change.to });
    }
    expect(copy).toEqual(after as any);
  });

  test('handles inherited names, shared values, cycles and depth', () => {
    expect(diffObject({}, { toString: 1 })).toEqual([
      { type: 'add', path: ['toString'], to: 1 },
    ]);

    const share = () => {
      let out: object = {};
      for (let i = 0; i < 40; i++) out = { a: out, b: out };
      return out;
    };
    expect(diffObject(share(), share())).toEqual([]);

    const loop = () => {
      const out: Record<string, unknown> = {};
      out.self = out;
      return out;
    };
    expect(() => diffObject(loop(), loop())).toThrow('nested deeper');
  });
});
