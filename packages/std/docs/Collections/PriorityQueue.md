<!-- handwritten -->

# PriorityQueue

A queue that always gives back its first item in order, whatever order they were added in.

## Members

| Member | Returns | Description |
| ------ | ------- | ----------- |
| `push(item)` | `number` | Adds an item and returns the new size. O(log n). |
| `pop()` | `T \| undefined` | Removes and returns the first item. O(log n). |
| `peek()` | `T \| undefined` | The first item, without removing it. O(1). |
| `toArray()` | `T[]` | The items in the order they would come out. |
| `clear()` | `void` | Removes every item. |
| `size` | `number` | The number of items queued. |

Items that compare as equal come out in the order they went in. Iterating gives a snapshot in order and leaves the queue as it is. Do not change an item in a way that affects its order while it is queued.

## Parameters

- **items** `Iterable<T>` — The items to start with.
- **options.compare** `(a: T, b: T) => number` — Orders two items as `sort` does. Defaults to ascending, so the smallest comes out first.

## Throws

Throws a `TypeError` if `compare` is not a function.

## Example

```js
const queue = new PriorityQueue([3, 1, 2]);
queue.pop() //=> 1
queue.peek() //=> 2

const jobs = new PriorityQueue([], {
  compare: (a, b) => b.priority - a.priority, // highest first
});
jobs.push({ name: 'email', priority: 1 });
jobs.push({ name: 'payment', priority: 9 });
jobs.pop() //=> { name: 'payment', priority: 9 }
```
