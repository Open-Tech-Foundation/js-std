import { describe, expect, mock, test } from 'runtime:test';

import {
  streamToArray,
  streamToBytes,
  streamToLines,
  streamToText,
  stringToBytes,
  toArrayIterAsync,
} from '../../src';

/** Never closes, so only a limit can end reading it. */
function endless<T>(chunk: T, cancel = mock.fn()): ReadableStream<T> {
  return new ReadableStream<T>({
    pull(controller) {
      controller.enqueue(chunk);
    },
    cancel,
  });
}

function from<T>(chunks: T[]): ReadableStream<T> {
  return new ReadableStream<T>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

const lines = (chunks: string[], maxLineLength: number) =>
  toArrayIterAsync(streamToLines(from(chunks), { maxLineLength }));

describe('Stream limits', () => {
  test('an endless stream is cut off and cancelled', async () => {
    const cancel = mock.fn();
    const bytes = new Uint8Array(100);

    await expect(
      streamToText(endless('abc', cancel), { maxBytes: 1000 }),
    ).rejects.toThrow('larger than 1000 bytes');
    await expect(
      streamToBytes(endless(bytes, cancel), { maxBytes: 1000 }),
    ).rejects.toThrow('larger than 1000 bytes');
    await expect(
      streamToArray(endless(1, cancel), { maxItems: 10 }),
    ).rejects.toThrow('more than 10 chunks');
    await expect(
      toArrayIterAsync(
        streamToLines(endless('abc', cancel), { maxLineLength: 100 }),
      ),
    ).rejects.toThrow('longer than 100 characters');
    expect(cancel).toHaveBeenCalledTimes(4);
  });

  test('a cancel that never settles does not hang the caller', async () => {
    const stuck = endless(
      'abc',
      mock.fn(() => new Promise(() => {})),
    );
    await expect(streamToText(stuck, { maxBytes: 1 })).rejects.toThrow(
      RangeError,
    );
  });

  test('a stream exactly at the limit is accepted', async () => {
    expect(await streamToText(from(['ab', 'cd']), { maxBytes: 4 })).toBe(
      'abcd',
    );
    expect(
      (await streamToBytes(from([new Uint8Array(4)]), { maxBytes: 4 })).length,
    ).toBe(4);
    expect(await streamToArray(from([1, 2]), { maxItems: 2 })).toEqual([1, 2]);
    expect(await streamToText(from<string>([]), { maxBytes: 0 })).toBe('');
  });

  test('text is measured in UTF-8 bytes, whichever way it arrives', async () => {
    const text = 'aé漢🔑';
    const size = stringToBytes(text).length;
    for (const chunk of [text, stringToBytes(text)]) {
      expect(await streamToText(from([chunk]), { maxBytes: size })).toBe(text);
      await expect(
        streamToText(from([chunk]), { maxBytes: size - 1 }),
      ).rejects.toThrow(RangeError);
    }
  });

  test('a line limit ignores the terminator and the number of lines', async () => {
    expect(await lines(['abc\r\nabc\nabc'], 3)).toEqual(['abc', 'abc', 'abc']);
    expect(await lines(['abc\r', '\nx'], 3)).toEqual(['abc', 'x']);
    expect(await lines(['a\n'.repeat(500)], 1)).toHaveLength(500);
    for (const chunks of [
      ['abcd\n'],
      ['ab', 'cd'],
      ['x\nabcd'],
      ['abcd\r\n'],
    ]) {
      await expect(lines(chunks, 3)).rejects.toThrow('longer than 3');
    }
  });

  test('a bad limit is rejected', async () => {
    for (const bad of [-1, 1.5, Number.NaN, '5' as any]) {
      await expect(
        streamToText(from(['a']), { maxBytes: bad }),
      ).rejects.toThrow('maxBytes');
      expect(() => streamToLines(from(['a']), { maxLineLength: bad })).toThrow(
        'maxLineLength',
      );
    }
  });
});
