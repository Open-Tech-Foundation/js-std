# naturalCompare

Compares two strings the way a person would order them, so `file2` comes before `file10`.

Each run of digits is compared as a whole number, however long it is. A `-` or a `.` is read as punctuation, not as part of a number.

## Parameters

- **a** `string` — The first string.
- **b** `string` — The second string.
- **options.locale** `string` — The locale whose alphabet orders the text (default `'en'`).

## Returns

`-1 | 0 | 1` — Negative when `a` comes first, positive when `b` does.

## Throws

Throws an `Error` if the runtime does not provide `Intl.Collator`.

## Example

```js
['file10', 'file2', 'file1'].sort((a, b) => naturalCompare(a, b))
//=> ['file1', 'file2', 'file10']
```
