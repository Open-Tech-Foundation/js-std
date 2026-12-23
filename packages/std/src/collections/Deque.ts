const MIN_CAPACITY = 16;

/**
 * A double-ended queue: adding and removing are O(1) at both ends.
 *
 * `Array.prototype.shift` has to move every remaining item, which makes a long
 * first-in, first-out queue slow. This keeps the items in a ring buffer
 * instead. The methods share their names and meaning with `Array`.
 *
 * @example
 * const queue = new Deque(['a', 'b']);
 * queue.push('c');
 * queue.shift() //=> 'a'
 */
export default class Deque<T> {
  // The capacity is always a power of two, so an index wraps with a mask.
  private buffer: (T | undefined)[] = new Array(MIN_CAPACITY);
  private head = 0;
  private length = 0;

  /** @param items The items to start with, front first. */
  constructor(items: Iterable<T> = []) {
    for (const item of items) {
      this.push(item);
    }
  }

  /** The number of items held. */
  get size(): number {
    return this.length;
  }

  /** Adds an item at the back and returns the new size. */
  push(item: T): number {
    this.reserve();
    this.buffer[this.slot(this.length)] = item;

    return ++this.length;
  }

  /** Adds an item at the front and returns the new size. */
  unshift(item: T): number {
    this.reserve();
    this.head = this.slot(-1);
    this.buffer[this.head] = item;

    return ++this.length;
  }

  /** Removes and returns the back item, or `undefined` when empty. */
  pop(): T | undefined {
    if (this.length === 0) {
      return undefined;
    }

    return this.take(this.slot(--this.length));
  }

  /** Removes and returns the front item, or `undefined` when empty. */
  shift(): T | undefined {
    if (this.length === 0) {
      return undefined;
    }

    const index = this.head;
    this.head = this.slot(1);
    this.length--;

    return this.take(index);
  }

  /** The item at a position from the front, or from the back when negative. */
  at(index: number): T | undefined {
    const position = Math.trunc(index) || 0;
    const offset = position < 0 ? position + this.length : position;

    return offset >= 0 && offset < this.length
      ? this.buffer[this.slot(offset)]
      : undefined;
  }

  /** Removes every item. */
  clear(): void {
    this.buffer = new Array(MIN_CAPACITY);
    this.head = 0;
    this.length = 0;
  }

  /** The items, front first. */
  toArray(): T[] {
    return [...this];
  }

  /** Iterates front to back. */
  *[Symbol.iterator](): IterableIterator<T> {
    for (let i = 0; i < this.length; i++) {
      yield this.buffer[this.slot(i)] as T;
    }
  }

  private slot(offset: number): number {
    return (this.head + offset) & (this.buffer.length - 1);
  }

  /** Empties a slot, so a removed item is not kept alive by the buffer. */
  private take(index: number): T | undefined {
    const item = this.buffer[index];
    this.buffer[index] = undefined;

    // Well under half, so pushes and pops around one size never resize twice.
    if (
      this.buffer.length > MIN_CAPACITY &&
      this.length <= this.buffer.length / 4
    ) {
      this.resize(this.buffer.length / 2);
    }

    return item;
  }

  private reserve(): void {
    if (this.length === this.buffer.length) {
      this.resize(this.buffer.length * 2);
    }
  }

  private resize(capacity: number): void {
    const next = new Array<T | undefined>(capacity);

    for (let i = 0; i < this.length; i++) {
      next[i] = this.buffer[this.slot(i)];
    }

    this.buffer = next;
    this.head = 0;
  }
}
