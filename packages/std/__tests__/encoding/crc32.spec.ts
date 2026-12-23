import { describe, expect, test } from 'runtime:test';

import { crc32, stringToBytes } from '../../src';

describe('crc32', () => {
  test('matches the published check values', () => {
    expect(crc32('123456789')).toBe(0xcbf43926);
    expect(crc32('')).toBe(0);
    expect(crc32('The quick brown fox jumps over the lazy dog')).toBe(
      0x414fa339,
    );
    expect(crc32(new Uint8Array(32))).toBe(0x190a55ad);
    expect(crc32(new Uint8Array(32).fill(0xff))).toBe(0xff6cab0b);
  });

  test('reads a string as UTF-8, and carries on from a previous checksum', () => {
    expect(crc32('é漢')).toBe(crc32(stringToBytes('é漢')));
    expect(crc32('6789', { previous: crc32('12345') })).toBe(0xcbf43926);
    expect(crc32('', { previous: 5 })).toBe(5);
  });

  test('rejects other input', () => {
    for (const bad of [null, 5, [1, 2], new ArrayBuffer(2)]) {
      expect(() => crc32(bad as any)).toThrow(TypeError);
    }
  });
});
