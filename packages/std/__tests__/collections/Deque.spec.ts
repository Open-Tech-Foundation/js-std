import { describe, expect, test } from 'runtime:test';

import { Deque, seededRandom } from '../../src';

describe('Deque', () => {
  test('adds and removes at both ends', () => {
    const deque = new Deque(['b']);
    expect(deque.push('c')).toBe(2);
    expect(deque.unshift('a')).toBe(3);
    expect([...deque]).toEqual(['a', 'b', 'c']);
    expect(deque.shift()).toBe('a');
    expect(deque.pop()).toBe('c');
    expect(deque.pop()).toBe('b');
    expect(deque.pop()).toBe(undefined);
    expect(deque.shift()).toBe(undefined);
    expect(deque.size).toBe(0);
  });

  test('at matches Array.prototype.at', () => {
    const items = ['a', 'b', 'c'];
    const deque = new Deque(items);
    for (const i of [0, 2, 3, -1, -3, -4, 1.7, -0.5, Number.NaN]) {
      expect(deque.at(i)).toBe(items.at(i));
    }
  });

  test('agrees with an array through growing, wrapping and shrinking', () => {
    const random = seededRandom(2);
    const deque = new Deque<number>();
    const model: number[] = [];
    for (let i = 0; i < 6000; i++) {
      // Mostly adds, then mostly removes, so it resizes both ways.
      const add = random() < (i < 3000 ? 0.7 : 0.25);
      const front = random() < 0.5;
      if (add) {
        expect(front ? deque.unshift(i) : deque.push(i)).toBe(
          front ? model.unshift(i) : model.push(i),
        );
      } else {
        expect(front ? deque.shift() : deque.pop()).toBe(
          front ? model.shift() : model.pop(),
        );
      }
      if (i % 500 === 0) {
        expect(deque.toArray()).toEqual(model);
      }
    }
    expect(deque.toArray()).toEqual(model);
  });

  test('releases removed items, and clear empties it', () => {
    const deque = new Deque([{}, {}, {}]);
    deque.shift();
    deque.pop();
    const { buffer } = deque as unknown as { buffer: unknown[] };
    expect(buffer.filter((x) => x !== undefined).length).toBe(1);
    deque.clear();
    expect(deque.toArray()).toEqual([]);
  });
});
