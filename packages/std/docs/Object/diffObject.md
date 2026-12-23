# diffObject

Lists what changed between two values, with the path to each change.

Plain objects and arrays are walked, and everything else is compared as a whole with `isEqual`. Arrays are compared position by position, so inserting at the front reports every item after it as changed.

Each `path` is an array that `get`, `set` and `unset` accept as it is.

## Parameters

- **before** `unknown` — The original value.
- **after** `unknown` — The new value.

## Returns

`ObjectChange[]` — The changes. Each has a `type` of `'add'`, `'remove'` or `'change'`, a `path`, and `from` and/or `to`. Empty when nothing changed.

## Throws

Throws a `RangeError` if the values are nested deeper than 512 levels, which includes circular ones.

## Example

```js
diffObject({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 3 }, d: 4 })
//=> [
//  { type: 'change', path: ['b', 'c'], from: 2, to: 3 },
//  { type: 'add', path: ['d'], to: 4 },
// ]
```
