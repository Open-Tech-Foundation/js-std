# combinationsIter

Returns a Generator over every way to choose `size` items, ignoring order.

Items are told apart by position, so a repeated value gives repeated combinations. They are produced one at a time, because their number grows very fast.

## Parameters

- **iterable** `Iterable<T>` — The items to choose from.
- **size** `number` — How many to choose.

## Returns

`Generator<T[]>` — A new generator of combinations.

## Throws

Throws a `RangeError` if `size` is not a non-negative integer.

## Example

```js
[...combinationsIter(['a', 'b', 'c'], 2)]
//=> [['a', 'b'], ['a', 'c'], ['b', 'c']]
```
