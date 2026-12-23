# streamToBytes

Reads a byte stream fully into a single `Uint8Array`.

## Parameters

- **stream** `ReadableStream<Uint8Array>` — The stream to drain.
- **options.maxBytes** `number` — The most bytes to read. Unlimited by default.

## Returns

`Promise<Uint8Array>` — The concatenated bytes.

## Throws

- `RangeError` — If the stream passes `maxBytes`; the stream is cancelled.

## Example

```js
await streamToBytes(response.body) //=> Uint8Array [...]
```
