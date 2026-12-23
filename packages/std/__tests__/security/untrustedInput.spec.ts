import {
  afterEach,
  beforeEach,
  clock,
  describe,
  expect,
  mock,
  test,
} from 'runtime:test';

import {
  Decimal,
  TtlCache,
  batchRun,
  camelCase,
  color,
  countBy,
  decodeBase32,
  difference,
  flattenObject,
  formatCurrency,
  groupBy,
  idleRun,
  intersection,
  isEqual,
  isJSONValue,
  isUnorderedEqual,
  mapKeys,
  memoizeRun,
  mergeAll,
  mergeStreams,
  omit,
  paceRun,
  parseQueryString,
  pascalCase,
  pick,
  pollRun,
  rateLimitRun,
  round,
  semverCompare,
  semverIsValid,
  semverSatisfies,
  set,
  sleep,
  streamToArray,
  streamToLines,
  stringifyQueryString,
  stripANSI,
  symDiff,
  timeoutRun,
  timingSafeEqual,
  toPath,
  toSet,
  toUnset,
  trim,
  unflattenObject,
  unique,
  unset,
  unzip,
  wordWrap,
  zip,
} from '../../src';

/** Fails when `fn` is slow enough to be quadratic on the inputs used here. */
function expectFast(fn: () => unknown): void {
  const start = performance.now();
  fn();
  expect(performance.now() - start).toBeLessThan(1000);
}

function nest(depth: number): Record<string, unknown> {
  let out: Record<string, unknown> = { end: 1 };
  for (let i = 0; i < depth; i++) {
    out = { a: out };
  }
  return out;
}

describe('Security > prototype pollution through coerced keys', () => {
  // `obj[['__proto__']]` reads the prototype, but `['__proto__']` is not
  // `=== '__proto__'`, so a path from parsed JSON walked past the guard.
  const PATHS = [
    '[["__proto__"],"isAdmin"]',
    '[[["__proto__"]],"isAdmin"]',
    '["__proto__","isAdmin"]',
    '[["constructor"],["prototype"],"isAdmin"]',
  ];

  afterEach(() => {
    delete (Object.prototype as any).isAdmin;
  });

  for (const json of PATHS) {
    test(`set and toSet refuse ${json}`, () => {
      set({}, JSON.parse(json), { value: true });
      toSet({}, JSON.parse(json), { value: true });
      expect('isAdmin' in {}).toBe(false);
    });
  }

  test('an object that stringifies to an unsafe key is refused', () => {
    let reads = 0;
    // Names a safe key when checked and an unsafe one when used.
    const shifty = { toString: () => (reads++ === 0 ? 'a' : '__proto__') };
    set({}, [shifty, 'isAdmin'] as any, { value: true });
    expect('isAdmin' in {}).toBe(false);
  });

  test('unset and toUnset cannot delete from the prototype', () => {
    const path = JSON.parse('[["__proto__"],"isAdmin"]');
    Object.defineProperty(Object.prototype, 'isAdmin', {
      value: 'kept',
      configurable: true,
    });
    unset({}, path);
    toUnset({}, path);
    expect('isAdmin' in {}).toBe(true);
  });

  test('pick and mapKeys do not replace the prototype of the result', () => {
    const source = JSON.parse('{"__proto__":{"isAdmin":true}}');
    const picked = pick(source, JSON.parse('[["__proto__"]]'));
    const mapped = mapKeys(
      { a: { isAdmin: true } },
      () => ['__proto__'] as any,
    );
    expect(Object.getPrototypeOf(picked)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(mapped)).toBe(Object.prototype);
  });

  test('ordinary, numeric and symbol segments still work', () => {
    const key = Symbol('key');
    expect(set({}, ['a', 0, 'b'], { value: 1 })).toEqual({ a: [{ b: 1 }] });
    expect(set({}, [key], { value: 1 })).toEqual({ [key]: 1 });
    expect(toPath(['a', 1, key])).toEqual(['a', 1, key]);
  });
});

describe('Security > names inherited from Object.prototype', () => {
  test('groupBy and countBy treat them as ordinary groups', () => {
    for (const k of ['toString', 'valueOf', 'hasOwnProperty']) {
      expect(groupBy([{ k }, { k }], 'k')).toEqual({ [k]: [{ k }, { k }] });
      expect(countBy([k, k], (x) => x)).toEqual({ [k]: 2 });
    }
  });

  test('parseQueryString does not read them as existing values', () => {
    expect(parseQueryString('toString[]=1')).toEqual({ toString: ['1'] });
    expect(parseQueryString('valueOf[a]=1')).toEqual({ valueOf: { a: '1' } });
  });

  test('color and formatCurrency reject them', () => {
    expect(() => color({ value: 'constructor' })).toThrow('Invalid Color');
    expect(() => color({ value: '__proto__' })).toThrow('Invalid Color');
    expect(() =>
      formatCurrency(1, { currency: 'USD', display: 'toString' as any }),
    ).toThrow('display option');
  });
});

describe('Security > parseQueryString arrays', () => {
  test('a named key cannot resize or break an array', () => {
    expect(parseQueryString('a[0]=x&a[length]=5')).toEqual({ a: ['x'] });
    expect(parseQueryString('a[0]=x&a[length]=4294967296')).toEqual({
      a: ['x'],
    });
    expect(parseQueryString('a[0]=x&a[push]=1&a[]=y')).toEqual({
      a: ['x', 'y'],
    });
    expect(parseQueryString('a[0]=x&a[map][z]=1')).toEqual({ a: ['x'] });
  });

  test('a far index cannot inflate an existing array', () => {
    const out = parseQueryString('a[0]=x&a[4294967290]=y');
    expect((out.a as unknown[]).length).toBe(1);
  });

  test('an array can still grow past the index limit one by one', () => {
    const query = Array.from({ length: 10_050 }, (_, i) => `a[${i}]=${i}`);
    const out = parseQueryString(query.join('&')).a as string[];
    expect(out.length).toBe(10_050);
    expect(out[10_049]).toBe('10049');
  });

  test('a key folded at the depth limit does not land on an array', () => {
    const out = parseQueryString('a[b][c][d][e][0]=x&a[b][c][d][e][0][f]=y');
    expect(JSON.stringify(out)).toContain('x');
  });
});

describe('Security > unflattenObject arrays', () => {
  test('a far index or a named key opens an object, keeping the values', () => {
    expect(unflattenObject({ 'a[0]': 1, 'a[100000000]': 2 })).toEqual({
      a: { 0: 1, 100000000: 2 },
    });
    expect(unflattenObject({ 'a[0]': 1, 'a.length': 4294967296 })).toEqual({
      a: { 0: 1, length: 4294967296 },
    });
  });
});

describe('Security > merging does not write to its sources', () => {
  test('a later source leaves an earlier one alone', () => {
    const first = { x: { a: 1 }, list: [1] };
    const second = { x: { b: 2 } };
    expect(mergeAll({}, first, second)).toEqual({
      x: { a: 1, b: 2 },
      list: [1],
    });
    expect(first).toEqual({ x: { a: 1 }, list: [1] });
    expect(second).toEqual({ x: { b: 2 } });
  });
});

describe('Security > color output is always numeric', () => {
  test('text and missing channels are rejected', () => {
    const evil = '1);background:url(//evil)';
    const inputs = [
      { r: 1, g: 2, b: 3, a: evil },
      { h: 1, s: 2, l: 3, a: evil },
      { l: 1, c: 0, h: 3, a: evil },
      { r: 1, g: 2 },
      [1, 2],
    ];
    for (const value of inputs) {
      expect(() => color({ value: value as any, to: 'rgba' })).toThrow(
        'Invalid Color',
      );
    }
  });

  test('oklch alpha is clamped like the other formats', () => {
    expect(color({ value: 'oklch(0.5 0.1 20 / 5)', to: 'rgba' })).toBe(
      color({ value: 'oklch(0.5 0.1 20 / 1)', to: 'rgba' }),
    );
  });
});

describe('Security > linear time on hostile strings', () => {
  const long = (chunk: string) => chunk.repeat(100_000);

  test('decodeBase32', () => {
    expectFast(() => {
      expect(() => decodeBase32(`${long('=====')}A`)).toThrow('padding');
    });
    expect(decodeBase32('MY======')).toEqual(new Uint8Array([102]));
  });

  test('toPath', () => {
    expectFast(() => toPath(`[${long('1')}`));
    expect(toPath('a[0][12].b')).toEqual(['a', '0', '12', 'b']);
  });

  test('camelCase and pascalCase', () => {
    expectFast(() => camelCase(`${long('A')}1`));
    expectFast(() => pascalCase(`${long('A')}1`));
    expect(camelCase('XMLHttpRequest')).toBe('xmlHttpRequest');
  });

  test('stripANSI', () => {
    expectFast(() => stripANSI(`\u001b]${long('0')}`));
    expectFast(() => stripANSI(long('\u001b]0;')));
    expectFast(() => stripANSI(`\u001b[${long('1;')}`));
  });

  test('trim with characters', () => {
    expectFast(() => trim(`a${long('x')}b`, 'x'));
  });

  test('Decimal', () => {
    expectFast(() => new Decimal(`0.${long('00000')}1`).add(1));
  });

  test('wordWrap with hard', () => {
    expectFast(() => wordWrap(long('a'), 10, { hard: true }));
    expect(wordWrap(long('ab'), 199_999, { hard: true }).length).toBe(200_001);
  });

  test('streamToLines with one long line in many chunks', async () => {
    // Pulled rather than queued up front: Node.js 20 is slow to take chunks off
    // a long queue, which is not what this measures.
    let sent = 0;
    const stream = new ReadableStream<string>({
      pull(controller) {
        if (sent++ < 50_000) {
          controller.enqueue('a'.repeat(20));
        } else {
          controller.enqueue('\r\nb\n\nc');
          controller.close();
        }
      },
    });
    const start = performance.now();
    const lines: string[] = [];
    for await (const line of streamToLines(stream)) {
      lines.push(line);
    }
    expect(performance.now() - start).toBeLessThan(1000);
    expect(lines.map((line) => line.length)).toEqual([1_000_000, 1, 0, 1]);
  });
});

describe('Security > large collections', () => {
  const objects = (from = 0) =>
    Array.from({ length: 3000 }, (_, i) => ({ id: from + i }));

  test('structural comparison is not quadratic', () => {
    expectFast(() => expect(unique(objects()).length).toBe(3000));
    expectFast(() =>
      expect(difference([objects(), objects(1)])).toEqual([{ id: 0 }]),
    );
    expectFast(() =>
      expect(intersection([objects(), objects(2999)])).toEqual([{ id: 2999 }]),
    );
    expectFast(() =>
      expect(symDiff([objects(), objects(1)])).toEqual([
        { id: 0 },
        { id: 3000 },
      ]),
    );
    expectFast(() =>
      expect(isUnorderedEqual(objects(), objects().reverse())).toBe(true),
    );
  });

  test('objects are still compared by content, not by their summary', () => {
    const deep = (end: number) => ({ a: { b: { c: { d: end } } } });
    expect(difference([[deep(1), deep(2)], [deep(2)]])).toEqual([deep(1)]);
    expect(unique([deep(1), deep(2), deep(1)])).toEqual([deep(1), deep(2)]);
    const bare = Object.assign(Object.create(null), { x: 1 });
    expect(isEqual({ x: 1 }, bare)).toBe(true);
    expect(difference([[{ x: 1 }], [bare]])).toEqual([]);
  });

  test('zip and unzip do not overflow the stack', () => {
    const rows = Array.from({ length: 200_000 }, () => [1]);
    expect(unzip(rows)[0].length).toBe(200_000);
    expect(zip(...rows.slice(0, 1000)).length).toBe(1);
  });
});

describe('Security > nesting depth', () => {
  test('isJSONValue answers however deep the input is', () => {
    expect(
      isJSONValue(JSON.parse('['.repeat(20_000) + ']'.repeat(20_000))),
    ).toBe(true);
    expect(isJSONValue(nest(20_000))).toBe(true);
  });

  test('isJSONValue visits a shared value once and still finds cycles', () => {
    let shared: Record<string, unknown> = {};
    for (let i = 0; i < 40; i++) {
      shared = { a: shared, b: shared };
    }
    expectFast(() => expect(isJSONValue(shared)).toBe(true));

    const cyclic: Record<string, unknown> = { list: [] };
    (cyclic.list as unknown[]).push({ cyclic });
    expect(isJSONValue(cyclic)).toBe(false);
  });

  test('flattenObject and stringifyQueryString report the limit', () => {
    expect(() => flattenObject(nest(9000))).toThrow('nested deeper');
    expect(() => stringifyQueryString(nest(9000))).toThrow('nested deeper');
    expect(Object.keys(flattenObject(nest(100))).length).toBe(1);
  });
});

describe('Security > stripANSI leaves no live sequence', () => {
  const ESC = '\u001b';

  test('a sequence cannot be reassembled from its leftovers', () => {
    for (const input of [
      `${ESC}${ESC}[31m[31mX`,
      `${ESC}${ESC}${ESC}[0m[0m]0;title\u0007X`,
      '\u009b\u009b31m31mX',
    ]) {
      expect(/[\u001b\u009b]/.test(stripANSI(input))).toBe(false);
    }
  });

  test('every kind of sequence is removed whole', () => {
    for (const sequence of [
      `${ESC}[S`,
      `${ESC}[2S`,
      `${ESC}[@`,
      `${ESC}[3X`,
      `${ESC}[5~`,
      `${ESC}[?25$p`,
      `${ESC}]8;;https://example.com${ESC}\\`,
      `${ESC}]52;c;ZXZpbA==\u0007`,
      `${ESC}P1;2q#data${ESC}\\`,
      `${ESC}_payload${ESC}\\`,
    ]) {
      expect(stripANSI(`a${sequence}b`)).toBe('ab');
    }
  });
});

describe('Security > comparisons that must not collide', () => {
  test('timingSafeEqual tells lone surrogates apart', () => {
    expect(timingSafeEqual('\ud800', '\ud801')).toBe(false);
    expect(timingSafeEqual('\ud800', '\ufffd')).toBe(false);
    expect(timingSafeEqual('pässword🔑', 'pässword🔑')).toBe(true);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
    expect(timingSafeEqual('é', new Uint8Array([0xc3, 0xa9]))).toBe(true);
  });

  test('SemVer versions too large to hold exactly are invalid', () => {
    expect(semverIsValid('9007199254740991.0.0')).toBe(true);
    expect(semverIsValid('9007199254740993.0.0')).toBe(false);
    expect(() => semverSatisfies('1.0.0', '>=9007199254740993.0.0')).toThrow(
      'Invalid SemVer range',
    );
  });

  test('large SemVer pre-release numbers compare digit by digit', () => {
    const v = (id: string) => `1.0.0-${id}`;
    const order = [
      '5',
      '9007199254740992',
      '9007199254740993',
      '10000000000000000000',
      '-a',
      'alpha',
    ];
    for (let i = 1; i < order.length; i++) {
      expect(semverCompare(v(order[i - 1]), v(order[i]))).toBe(-1);
      expect(semverCompare(v(order[i]), v(order[i - 1]))).toBe(1);
    }
  });

  test('isEqual compares which keys two errors have', () => {
    const withKey = (key: string) =>
      Object.assign(new Error('x'), { [key]: undefined });
    expect(isEqual(withKey('a'), withKey('b'))).toBe(false);
    expect(isEqual(withKey('a'), withKey('a'))).toBe(true);
  });
});

describe('Security > waits longer than a timer can hold', () => {
  // `setTimeout` fires at once past 2^31 - 1 ms.
  const LONG = 2 ** 31 + 1000;

  beforeEach(() => {
    clock.freeze();
  });

  afterEach(() => {
    clock.release();
  });

  const settle = async () => {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
    }
  };

  test('sleep waits the full time and can still be aborted', async () => {
    const done = mock.fn();
    sleep(LONG).then(done);
    clock.advance(LONG - 1);
    await settle();
    expect(done).toHaveBeenCalledTimes(0);
    clock.advance(1);
    await settle();
    expect(done).toHaveBeenCalledTimes(1);

    const controller = new AbortController();
    const aborted = sleep(LONG, { signal: controller.signal });
    clock.advance(2 ** 31);
    controller.abort(new Error('stop'));
    await expect(aborted).rejects.toThrow('stop');
  });

  test('the flow helpers wait too', async () => {
    const calls: string[] = [];
    const log = (name: string) => () => {
      calls.push(name);
    };

    idleRun(log('idle'), LONG)();
    paceRun(log('pace'), LONG, { leading: false })();
    batchRun(
      async (items: []) => {
        calls.push('batch');
        return items;
      },
      { delay: LONG },
    )().catch(() => {});
    const limited = rateLimitRun(log('limit'), 1, { period: LONG });
    limited();
    limited();
    timeoutRun(() => new Promise(() => {}), LONG).catch(log('timeout'));
    pollRun(() => false, {
      until: () => false,
      interval: LONG * 2,
      timeout: LONG,
    }).catch(log('poll'));

    await settle();
    clock.advance(LONG - 1);
    await settle();
    expect(calls).toEqual(['limit']);

    clock.advance(1);
    await settle();
    expect(calls.sort()).toEqual(
      ['batch', 'idle', 'limit', 'limit', 'pace', 'poll', 'timeout'].sort(),
    );
  });
});

describe('Security > long waits on real timers', () => {
  // The frozen clock above has no 32-bit limit, so only a real timer shows a
  // wait ending at once. Everything started here is cancelled again.
  const LONG = 2 ** 31 + 1000;

  test('nothing ends early', async () => {
    const calls: string[] = [];
    const log = (name: string) => () => {
      calls.push(name);
    };
    const controller = new AbortController();
    const { signal } = controller;

    const idle = idleRun(log('idle'), LONG);
    const pace = paceRun(log('pace'), LONG, { leading: false });
    const batch = batchRun(
      async (items: [number][]) => {
        calls.push(`batch of ${items.length}`);
        return items;
      },
      { delay: LONG, limit: 2 },
    );
    idle();
    pace();
    const first = batch(1);
    const slept = sleep(LONG, { signal }).then(log('sleep'), log('aborted'));
    const polled = pollRun(() => false, {
      until: () => false,
      interval: LONG,
      timeout: LONG,
      signal,
    }).catch(log('poll'));

    // Outlasts the others only if its own timeout does not fire.
    await timeoutRun(() => sleep(40), LONG);
    expect(calls).toEqual([]);

    idle.cancel();
    pace.cancel();
    controller.abort();
    await Promise.all([first, batch(2), slept, polled]);
    expect(calls.sort()).toEqual(['aborted', 'batch of 2', 'poll']);
  });
});

describe('Security > bounded memory', () => {
  test('TtlCache drops expired entries while only being written to', () => {
    clock.freeze();
    try {
      const cache = new TtlCache<number, number>(10);
      for (let i = 0; i < 5000; i++) {
        cache.set(i, i);
        clock.advance(1);
      }
      // `size` prunes, so look at what is really held.
      const { map } = cache as unknown as { map: Map<number, unknown> };
      expect(map.size).toBeLessThan(200);
      expect(cache.get(4999)).toBe(4999);
    } finally {
      clock.release();
    }
  });

  test('memoizeRun counts results that share a key', async () => {
    const func = mock.fn(async (_id: string, n: number) => n);
    const memoized = memoizeRun(func, { key: (id) => id, maxSize: 2 });

    for (const n of [1, 2, 3]) {
      expect(await memoized('same', n)).toBe(n);
    }
    expect(func).toHaveBeenCalledTimes(3);
    await memoized('same', 3);
    await memoized('same', 2);
    expect(func).toHaveBeenCalledTimes(3);
    await memoized('same', 1);
    expect(func).toHaveBeenCalledTimes(4);
  });

  test('mergeStreams reads no further ahead than it has to', async () => {
    let pulled = 0;
    const source = new ReadableStream<number>(
      {
        pull(controller) {
          pulled++;
          if (pulled > 1000) controller.close();
          else controller.enqueue(pulled);
        },
      },
      { highWaterMark: 0 },
    );
    const reader = mergeStreams(source).getReader();
    await reader.read();
    await sleep(20);
    expect(pulled).toBeLessThan(10);

    let count = 1;
    while (!(await reader.read()).done) count++;
    expect(count).toBe(1000);
  });

  test('mergeStreams cancels the other sources when one fails', async () => {
    const cancel = mock.fn();
    const endless = new ReadableStream<number>({ cancel });
    const failing = new ReadableStream<number>({
      start(controller) {
        controller.error(new Error('broken'));
      },
    });
    await expect(streamToArray(mergeStreams(endless, failing))).rejects.toThrow(
      'broken',
    );
    await sleep(5);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  test('mergeStreams can be cancelled after a source has ended', async () => {
    const cancel = mock.fn();
    const ended = new ReadableStream<number>({
      start(controller) {
        controller.close();
      },
    });
    const merged = mergeStreams(ended, new ReadableStream<number>({ cancel }));
    await sleep(5);
    await merged.cancel('done');
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

describe('Security > arguments that size the work', () => {
  test('Decimal places are bounded', () => {
    for (const dp of [1e9, 1.5, Number.NaN]) {
      expect(() => new Decimal('1.5').toFixed(dp)).toThrow('Decimal places');
      expect(() => new Decimal('1.5').round(dp)).toThrow('Decimal places');
    }
    expect(new Decimal('1.5').toFixed(3)).toBe('1.500');
  });
});

describe('Correctness found while reviewing', () => {
  test('Decimal floor and ceil keep a whole number written with zeros', () => {
    expect(new Decimal('-1.0').floor().toString()).toBe('-1');
    expect(new Decimal('1.0').ceil().toString()).toBe('1');
    expect(new Decimal('-1.5').floor().toString()).toBe('-2');
    expect(new Decimal('1.5').ceil().toString()).toBe('2');
  });

  test('Decimal modulo is exact', () => {
    const almost = `${'9'.repeat(25)}`;
    expect(new Decimal(almost).modulo(`1${'0'.repeat(25)}`).toString()).toBe(
      almost,
    );
    expect(new Decimal('-5.5').modulo(2).toString()).toBe('-1.5');
  });

  test('round handles numbers written with an exponent', () => {
    expect(round(1e21, 2)).toBe(1e21);
    expect(round(1e-7, 2)).toBe(0);
    expect(round(1.005, 2)).toBe(1.01);
  });

  test('trim takes every character literally', () => {
    expect(trim('a-z-hello-z-a', 'a-z')).toBe('hello');
    expect(trim('zxz', 'z-a')).toBe('x');
    expect(trim('🔑🔒x🔑', '🔑')).toBe('🔒x');
  });

  test('omit passes over a path that runs through null', () => {
    expect(omit({ a: null, b: 1 }, 'a.b')).toEqual({ a: null, b: 1 });
  });
});
