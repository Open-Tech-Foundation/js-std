/** Options for {@link PriorityQueue}. */
export interface PriorityQueueOptions<T> {
  /**
   * Orders two items the way `Array.prototype.sort` does: negative when `a`
   * comes out first. Defaults to ascending, so the smallest comes out first.
   */
  compare?: (a: T, b: T) => number;
}

interface Node<T> {
  item: T;
  order: number;
}

function ascending<T>(a: T, b: T): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * A queue that always gives back its first item in order, whatever order they
 * were added in.
 *
 * Backed by a binary heap: adding and removing are O(log n), looking at the
 * front is O(1), and building one from existing items is O(n). Items that
 * compare as equal come out in the order they went in.
 *
 * Do not change an item in a way that affects its order while it is queued.
 *
 * @example
 * const queue = new PriorityQueue([3, 1, 2]);
 * queue.pop() //=> 1
 *
 * @example
 * const jobs = new PriorityQueue([], {
 *   compare: (a, b) => b.priority - a.priority, // highest first
 * });
 */
export default class PriorityQueue<T> {
  private heap: Node<T>[] = [];
  private readonly compare: (a: T, b: T) => number;
  private added = 0;

  /**
   * @param items The items to start with.
   * @param options The ordering.
   */
  constructor(items: Iterable<T> = [], options: PriorityQueueOptions<T> = {}) {
    const { compare = ascending } = options;

    if (typeof compare !== 'function') {
      throw new TypeError('The compare option must be a function.');
    }

    this.compare = compare;

    for (const item of items) {
      this.heap.push({ item, order: this.added++ });
    }

    for (let i = (this.heap.length >> 1) - 1; i >= 0; i--) {
      this.sink(i);
    }
  }

  /** The number of items queued. */
  get size(): number {
    return this.heap.length;
  }

  /** Adds an item and returns the new size. */
  push(item: T): number {
    this.heap.push({ item, order: this.added++ });
    this.rise(this.heap.length - 1);

    return this.heap.length;
  }

  /** Removes and returns the first item, or `undefined` when empty. */
  pop(): T | undefined {
    const first = this.heap[0];
    const last = this.heap.pop();

    if (last !== undefined && this.heap.length > 0) {
      this.heap[0] = last;
      this.sink(0);
    }

    return first?.item;
  }

  /** Returns the first item without removing it. */
  peek(): T | undefined {
    return this.heap[0]?.item;
  }

  /** Removes every item. */
  clear(): void {
    this.heap = [];
  }

  /** The items in the order they would come out, leaving the queue as it is. */
  toArray(): T[] {
    return [...this.heap]
      .sort((a, b) => this.compare(a.item, b.item) || a.order - b.order)
      .map((node) => node.item);
  }

  /** Iterates a snapshot in the order the items would come out. */
  [Symbol.iterator](): IterableIterator<T> {
    return this.toArray()[Symbol.iterator]();
  }

  private isBefore(a: Node<T>, b: Node<T>): boolean {
    const result = this.compare(a.item, b.item);

    return result === 0 ? a.order < b.order : result < 0;
  }

  private rise(from: number): void {
    const { heap } = this;
    const node = heap[from];
    let index = from;

    while (index > 0) {
      const parent = (index - 1) >> 1;

      if (!this.isBefore(node, heap[parent])) {
        break;
      }

      heap[index] = heap[parent];
      index = parent;
    }

    heap[index] = node;
  }

  private sink(from: number): void {
    const { heap } = this;
    const node = heap[from];
    let index = from;

    while (true) {
      let child = index * 2 + 1;

      if (child >= heap.length) {
        break;
      }

      if (
        child + 1 < heap.length &&
        this.isBefore(heap[child + 1], heap[child])
      ) {
        child++;
      }

      if (!this.isBefore(heap[child], node)) {
        break;
      }

      heap[index] = heap[child];
      index = child;
    }

    heap[index] = node;
  }
}
