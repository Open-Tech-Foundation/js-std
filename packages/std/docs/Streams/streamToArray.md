# streamToArray

Reads a stream fully into an array of its chunks.

Works on a stream of any chunk type, so it is the general form of
`streamToText` and `streamToBytes`.

## Parameters

- **stream** `ReadableStream<T>` — The stream to drain.
- **options.maxItems** `number` — The most chunks to read. Unlimited by default.

## Returns

`Promise<T[]>` — The chunks, in order.

## Throws

- `RangeError` — If the stream passes `maxItems`; the stream is cancelled.

## Example

```js
await streamToArray(stream) //=> ['a', 'b', 'c']
```
