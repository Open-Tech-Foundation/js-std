import { describe, expect, test } from 'runtime:test';

import { PriorityQueue, seededRandom } from '../../src';

function drain<T>(queue: PriorityQueue<T>): T[] {
  const out: T[] = [];
  while (queue.size > 0) {
    out.push(queue.pop() as T);
  }
  return out;
}

describe('PriorityQueue', () => {
  test('gives back the smallest first by default', () => {
    const queue = new PriorityQueue([3, 1, 2]);
    expect(queue.push(0)).toBe(4);
    expect(queue.peek()).toBe(0);
    expect(drain(queue)).toEqual([0, 1, 2, 3]);
    expect(queue.pop()).toBe(undefined);
    expect(queue.peek()).toBe(undefined);
  });

  test('uses compare, and keeps equal items in the order they came', () => {
    const queue = new PriorityQueue<{ id: string; p: number }>([], {
      compare: (a, b) => b.p - a.p,
    });
    for (const [id, p] of [
      ['a', 1],
      ['b', 5],
      ['c', 1],
      ['d', 5],
      ['e', 1],
    ] as const) {
      queue.push({ id, p });
    }
    expect(queue.toArray().map((x) => x.id)).toEqual(['b', 'd', 'a', 'c', 'e']);
    expect(drain(queue).map((x) => x.id)).toEqual(['b', 'd', 'a', 'c', 'e']);
  });

  test('holds undefined and null as items', () => {
    const queue = new PriorityQueue<unknown>([undefined, null], {
      compare: () => 0,
    });
    expect(queue.pop()).toBe(undefined);
    expect(queue.size).toBe(1);
    expect(queue.pop()).toBe(null);
  });

  test('iterating and toArray leave it alone; clear empties it', () => {
    const queue = new PriorityQueue(new Set([2, 1]));
    expect([...queue]).toEqual([1, 2]);
    expect(queue.size).toBe(2);
    queue.clear();
    expect(queue.size).toBe(0);
  });

  test('agrees with sort over random pushes and pops', () => {
    const random = seededRandom(1);
    const start = Array.from({ length: 50 }, () => Math.floor(random() * 40));
    const queue = new PriorityQueue(start);
    const model = [...start];
    for (let i = 0; i < 2000; i++) {
      if (random() < 0.5) {
        const n = Math.floor(random() * 40);
        queue.push(n);
        model.push(n);
      } else {
        model.sort((a, b) => a - b);
        expect(queue.pop()).toBe(model.shift());
      }
    }
    expect(queue.size).toBe(model.length);
  });

  test('rejects a compare that is not a function', () => {
    expect(() => new PriorityQueue([], { compare: 1 as any })).toThrow(
      TypeError,
    );
  });
});
