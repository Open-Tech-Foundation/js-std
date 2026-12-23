# parseBytes

Parses a human-readable size into a number of bytes, the reverse of `formatBytes`.

`KB`, `MB` and the rest are powers of 1000, and `KiB`, `MiB` and the rest are powers of 1024. Case and the space before the unit do not matter, and a number on its own is bytes.

## Parameters

- **str** `string` — The size to parse.

## Returns

`number` — The number of bytes, rounded to a whole byte.

## Throws

Throws a `TypeError` if the input is not a size.

## Example

```js
parseBytes('10 MB') //=> 10000000
parseBytes('1.5 KiB') //=> 1536
parseBytes('512') //=> 512
```
