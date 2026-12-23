import isEqual from '../assert/isEqual';
import isArrayBuffer from '../types/isArrayBuffer';
import isDataView from '../types/isDataView';
import isError from '../types/isError';
import isMap from '../types/isMap';
import isPlainObject from '../types/isPlainObject';
import isRegExp from '../types/isRegExp';
import isSet from '../types/isSet';
import isTypedArray from '../types/isTypedArray';

type CacheEntry<T, Args extends any[]> = {
  args: Args;
  result: Promise<T>;
  timestamp: number;
};

let nextRefId = 1;
const refIds = new WeakMap<object, number>();
let nextSymbolId = 1;

/**
 * Identities for the unique symbols seen as cache keys.
 *
 * Weak, deliberately. A strong `Map` here was never emptied — not by `clear`,
 * not by eviction, and not by the cache being garbage — so every distinct
 * symbol ever passed to any memoized function stayed for the life of the
 * process. Memoizing over anything an outside caller chooses is the ordinary
 * use of this function, and 200,000 symbol-keyed calls held about 26 MB after
 * `clear()`, against a cache bounded to two entries.
 */
const symbolIds = new WeakMap<symbol, number>();

function getRefId(value: object): number {
  let id = refIds.get(value);
  if (id === undefined) {
    id = nextRefId++;
    refIds.set(value, id);
  }
  return id;
}

/**
 * A stable key for a symbol.
 *
 * A registered symbol is interned by its key, so `Symbol.for('a')` is the same
 * symbol wherever it is reached and the key alone identifies it — nothing has
 * to be recorded, which also keeps registered symbols out of the `WeakMap`
 * that cannot hold them. Every other symbol is identified by reference.
 */
function getSymbolKey(value: symbol): string {
  const registered = Symbol.keyFor(value);

  if (registered !== undefined) {
    return `for:${JSON.stringify(registered)}`;
  }

  let id = symbolIds.get(value);
  if (id === undefined) {
    id = nextSymbolId++;
    symbolIds.set(value, id);
  }
  return `id:${id}`;
}

function serializeBytes(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, '0');
  }
  return out;
}

function serializeValue(value: unknown, seen: Map<object, number>): string {
  if (value === null) return 'null';

  switch (typeof value) {
    case 'undefined':
      return 'undefined';
    case 'boolean':
      return `bool:${value}`;
    case 'number':
      if (Number.isNaN(value)) return 'number:NaN';
      if (Object.is(value, -0)) return 'number:-0';
      return `number:${value}`;
    case 'string':
      return `string:${JSON.stringify(value)}`;
    case 'bigint':
      return `bigint:${value.toString()}`;
    case 'symbol':
      return `symbol-ref:${getSymbolKey(value)}`;
    case 'function':
      return `function-ref:${getRefId(value)}`;
    case 'object':
      break;
  }

  const obj = value as object;
  const seenId = seen.get(obj);
  if (seenId !== undefined) {
    return `ref:${seenId}`;
  }

  const id = seen.size + 1;
  seen.set(obj, id);

  if (Array.isArray(value)) {
    const items: string[] = [];
    for (let i = 0; i < value.length; i++) {
      if (Object.hasOwn(value, i)) {
        items.push(serializeValue(value[i], seen));
      } else {
        items.push('hole');
      }
    }
    return `array#${id}[${items.join(',')}]`;
  }

  if (isPlainObject(value)) {
    const stringKeys = Object.keys(value).sort();
    const symbolKeys = Object.getOwnPropertySymbols(value).sort((a, b) => {
      const keyA = getSymbolKey(a);
      const keyB = getSymbolKey(b);
      return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
    });
    const parts = [
      ...stringKeys.map(
        (key) =>
          `${JSON.stringify(key)}:${serializeValue((value as any)[key], seen)}`,
      ),
      ...symbolKeys.map(
        (key) =>
          `@@symbol:${getSymbolKey(key)}:${serializeValue((value as any)[key], seen)}`,
      ),
    ];
    const protoTag =
      Object.getPrototypeOf(value) === null ? 'nullproto' : 'object';
    return `${protoTag}#${id}{${parts.join(',')}}`;
  }

  if (value instanceof Date) {
    return `date:${value.getTime()}`;
  }

  if (isRegExp(value)) {
    return `regexp:${JSON.stringify(value.source)}/${value.flags}@${value.lastIndex}`;
  }

  if (isMap(value)) {
    const parts = Array.from(value.entries(), ([key, val]) => {
      return `${serializeValue(key, seen)}=>${serializeValue(val, seen)}`;
    });
    return `map#${id}{${parts.join(',')}}`;
  }

  if (isSet(value)) {
    const parts = Array.from(value.values(), (item) =>
      serializeValue(item, seen),
    );
    return `set#${id}[${parts.join(',')}]`;
  }

  if (isArrayBuffer(value)) {
    return `arraybuffer:${serializeBytes(new Uint8Array(value))}`;
  }

  if (isTypedArray(value)) {
    const ctor = value.constructor.name;
    return `${ctor}:${value.byteOffset}:${value.length}:${serializeBytes(
      new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
    )}`;
  }

  if (isDataView(value)) {
    return `dataview:${value.byteOffset}:${value.byteLength}:${serializeBytes(
      new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
    )}`;
  }

  if (isError(value)) {
    const keys = Object.keys(value).sort();
    const extra = keys.map(
      (key) =>
        `${JSON.stringify(key)}:${serializeValue((value as any)[key], seen)}`,
    );
    return `error#${id}{name:${JSON.stringify(value.name)},message:${JSON.stringify(
      value.message,
    )},cause:${serializeValue(value.cause, seen)},${extra.join(',')}}`;
  }

  return `object-ref:${getRefId(obj)}`;
}

/** The number of keys held before the least recently used one is dropped. */
export const DEFAULT_MAX_SIZE = 1000;

export interface MemoizeRunOptions<Args extends any[]> {
  /** How long a cached result stays usable, in milliseconds. Unlimited by default. */
  maxAge?: number;
  /**
   * The number of results to hold, across all keys. Defaults to `DEFAULT_MAX_SIZE`
   * (1000); pass `Infinity` for the unbounded cache.
   */
  maxSize?: number;
  /** Derives the cache key from the arguments. Defaults to structural serialisation. */
  key?: (...args: Args) => string;
}

/** The memoized function returned by {@link memoizeRun}. */
export interface MemoizeRunFn<T, Args extends any[]> {
  (...args: Args): Promise<T>;
  /** Empties the cache. */
  clear(): void;
}

/**
 * Caches the results of an asynchronous function.
 * Supports Single Flight (concurrent request de-duplication) and TTL.
 *
 * The cache holds `maxSize` keys and drops the least recently used one beyond
 * that. It is bounded by default because `maxAge` alone does not bound it:
 * expiry is checked when a key is looked up, so a key that is never asked for
 * again is never reached and its entry stays. Memoizing over anything an
 * outside caller chooses — a user id, a URL, a search term — would otherwise
 * grow without limit, and 200,000 distinct keys hold about 72 MB.
 *
 * Pass `maxSize: Infinity` for the unbounded behaviour, where the argument
 * space is known to be small and every result is worth keeping.
 *
 * @example
 * const memoized = memoizeRun(fetchUser, { maxAge: 5000 });
 *
 * @example
 * // A hot path over a small, fixed set of keys.
 * const config = memoizeRun(loadConfig, { maxSize: Infinity });
 */
export default function memoizeRun<T, Args extends any[]>(
  func: (...args: Args) => Promise<T>,
  options: MemoizeRunOptions<Args> = {},
): MemoizeRunFn<T, Args> {
  const { maxAge, maxSize = DEFAULT_MAX_SIZE, key: keyFn } = options;

  if (maxSize < 1 || Number.isNaN(maxSize)) {
    throw new RangeError('The maxSize must be at least 1.');
  }

  const cache = new Map<string, CacheEntry<T, Args>[]>();

  // Results held across every key. A custom `key` can give one key to many
  // different argument lists, so counting keys alone would not bound this.
  let held = 0;

  /** Replaces the entries under a key, leaving its position alone. */
  const store = (key: string, entries: CacheEntry<T, Args>[]): void => {
    held += entries.length - (cache.get(key)?.length ?? 0);

    if (entries.length > 0) {
      cache.set(key, entries);
    } else {
      cache.delete(key);
    }
  };

  /** Drops the oldest results until the cache is within `maxSize`. */
  const evict = (): void => {
    while (held > maxSize) {
      const oldest = cache.entries().next();
      if (oldest.done) {
        break;
      }

      const [key, entries] = oldest.value;
      store(key, entries.slice(1));
    }
  };

  const memoized = async (...args: Args): Promise<T> => {
    const key = keyFn
      ? keyFn(...args)
      : serializeValue(args, new Map<object, number>());
    const now = Date.now();
    const bucket = cache.get(key);

    if (bucket) {
      const activeEntries = bucket.filter((entry) => {
        return maxAge === undefined || now - entry.timestamp <= maxAge;
      });

      if (activeEntries.length > 0) {
        // Re-inserting moves the key to the end, making it the most recently
        // used; `set` on a key already present leaves the order alone.
        store(key, []);
        store(key, activeEntries);

        for (const entry of activeEntries) {
          if (isEqual(entry.args, args)) {
            return entry.result;
          }
        }
      } else {
        store(key, []);
      }
    }

    const promise = func(...args);
    const entry: CacheEntry<T, Args> = {
      args,
      result: promise,
      timestamp: now,
    };
    store(key, [...(cache.get(key) ?? []), entry]);
    evict();

    try {
      return await promise;
    } catch (error) {
      const current = cache.get(key);
      if (current) {
        store(
          key,
          current.filter((item) => item !== entry),
        );
      }
      throw error;
    }
  };

  memoized.clear = () => {
    cache.clear();
    held = 0;
  };

  return memoized;
}
