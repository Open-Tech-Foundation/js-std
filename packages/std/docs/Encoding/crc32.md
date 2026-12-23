# crc32

Computes the CRC-32 checksum used by ZIP, gzip and PNG.

It detects accidental damage only. Anyone can craft data to match a given checksum, so use `sha256` or `hmacSHA256` wherever that matters.

## Parameters

- **input** `string | Uint8Array` — The data. A string is read as UTF-8.
- **options.previous** `number` — The checksum of the preceding data, to carry on from (default `0`).

## Returns

`number` — The checksum, as an unsigned 32-bit integer.

## Throws

Throws a `TypeError` if the input is neither a string nor a `Uint8Array`.

## Example

```js
crc32('123456789') //=> 3421780262
crc32('6789', { previous: crc32('12345') }) //=> 3421780262
```
