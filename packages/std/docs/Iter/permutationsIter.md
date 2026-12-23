# permutationsIter

Returns a Generator over every way to arrange `size` of the items.

Items are told apart by position, so a repeated value gives repeated arrangements. They are produced one at a time, because their number grows very fast: 13 items have over six billion.

## Parameters

- **iterable** `Iterable<T>` — The items to arrange.
- **size** `number` — How many to use each time. Defaults to all of them.

## Returns

`Generator<T[]>` — A new generator of permutations.

## Throws

Throws a `RangeError` if `size` is not a non-negative integer.

## Example

```js
[...permutationsIter(['a', 'b', 'c'], 2)]
//=> [['a', 'b'], ['a', 'c'], ['b', 'a'], ['b', 'c'], ['c', 'a'], ['c', 'b']]
```
