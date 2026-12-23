<!-- handwritten -->

# Deque

A double-ended queue that adds and removes at either end in constant time.

## Members

| Member | Returns | Description |
| ------ | ------- | ----------- |
| `push(item)` / `unshift(item)` | `number` | Adds at the back / front and returns the new size. |
| `pop()` / `shift()` | `T \| undefined` | Removes from the back / front. |
| `at(index)` | `T \| undefined` | The item at a position; negative counts from the back. |
| `toArray()` | `T[]` | The items, front first. |
| `clear()` | `void` | Removes every item. |
| `size` | `number` | The number of items held. |

`Array.prototype.shift` can move every remaining item, which makes a long first-in, first-out queue slow. The method names and meanings match `Array`.

## Parameters

- **items** `Iterable<T>` — The items to start with, front first.

## Example

```js
const queue = new Deque(['a', 'b']);
queue.push('c');
queue.shift() //=> 'a'
queue.at(-1) //=> 'c'
[...queue] //=> ['b', 'c']
```
