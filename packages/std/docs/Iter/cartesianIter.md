# cartesianIter

Returns a Generator over every way to take one item from each iterable: their Cartesian product.

It replaces a nest of `for` loops. The rows are produced one at a time, but the sources are read into memory first. If any of them is empty there are no rows.

## Parameters

- **iterables** `Iterable[]` — The source iterables. They must be finite.

## Returns

`Generator<Array>` — A new generator of rows, with the last iterable turning fastest.

## Example

```js
[...cartesianIter(['S', 'M'], ['red', 'blue'])]
//=> [['S', 'red'], ['S', 'blue'], ['M', 'red'], ['M', 'blue']]
```
