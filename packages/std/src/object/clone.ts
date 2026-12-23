import isArray from '../types/isArray';
import isArrayBuffer from '../types/isArrayBuffer';
import isDataView from '../types/isDataView';
import isError from '../types/isError';
import isMap from '../types/isMap';
import isObject from '../types/isObject';
import isPlainObject from '../types/isPlainObject';
import isRegExp from '../types/isRegExp';
import isSet from '../types/isSet';
import isTypedArray, { type TypedArray } from '../types/isTypedArray';
import isUnsafeKey from './isUnsafeKey';
import { checkDepth } from './maxDepth';

interface TypedArrayConstructor {
  new (buf: ArrayBufferLike, offset: number, len: number): TypedArray;
}

interface ArrayBufferConstructor {
  new (byteLength: number, options?: { maxByteLength: number }): ArrayBuffer;
}

/**
 * Writes an own property on a clone.
 *
 * A clone has to keep every key, so the unsafe ones are defined rather than
 * skipped: assigning `__proto__` would run the accessor on `Object.prototype`
 * and replace the clone's prototype, while defining it adds a plain property.
 */
function setOwn(target: object, key: PropertyKey, value: unknown): void {
  if (isUnsafeKey(key)) {
    Object.defineProperty(target, key, {
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    return;
  }

  (target as Record<PropertyKey, unknown>)[key] = value;
}

function cloneObj<T>(
  obj: T,
  objRefMap: WeakMap<WeakKey, unknown>,
  depth = 0,
): T {
  checkDepth(depth, 'clone');

  if (!isObject(obj)) {
    return obj;
  }

  if (objRefMap.has(obj as WeakKey)) {
    return objRefMap.get(obj as WeakKey) as T;
  }

  if (isPlainObject(obj)) {
    const cObj: Record<string | symbol, unknown> =
      Object.getPrototypeOf(obj) === null ? Object.create(null) : {};
    objRefMap.set(obj, cObj);

    for (const [k, v] of Object.entries(obj)) {
      setOwn(cObj, k, cloneObj(v, objRefMap, depth + 1));
    }

    for (const sym of Object.getOwnPropertySymbols(obj)) {
      cObj[sym as unknown as string] = cloneObj(
        (obj as Record<string | symbol, unknown>)[sym],
        objRefMap,
        depth + 1,
      );
    }

    return cObj as T;
  }

  if (isArray(obj)) {
    const arr = new Array(obj.length);
    objRefMap.set(obj, arr);
    obj.forEach((v, i) => {
      arr[i] = cloneObj(v, objRefMap, depth + 1);
    });

    return arr as T;
  }

  if (obj instanceof Date) {
    const d = new Date(obj);
    objRefMap.set(obj, d);
    return d as T;
  }

  if (isMap(obj)) {
    const map = new Map();
    objRefMap.set(obj, map);

    for (const [key, value] of obj) {
      map.set(
        cloneObj(key, objRefMap, depth + 1),
        cloneObj(value, objRefMap, depth + 1),
      );
    }

    return map as T;
  }

  if (isSet(obj)) {
    const set = new Set();
    objRefMap.set(obj, set);

    for (const item of obj) {
      set.add(cloneObj(item, objRefMap, depth + 1));
    }

    return set as T;
  }

  if (isError(obj)) {
    // Read from the prototype, as the error may carry an own `constructor` key.
    const c = new (Object.getPrototypeOf(obj).constructor as any)(obj.message);
    objRefMap.set(obj, c);

    if (obj.name !== c.name) {
      c.name = obj.name;
    }
    c.stack = obj.stack;

    if ('cause' in obj) {
      c.cause = cloneObj(obj.cause, objRefMap, depth + 1);
    }

    for (const key of Object.keys(obj)) {
      setOwn(
        c,
        key,
        cloneObj((obj as Record<string, unknown>)[key], objRefMap, depth + 1),
      );
    }

    for (const sym of Object.getOwnPropertySymbols(obj)) {
      c[sym] = cloneObj(
        (obj as Record<string | symbol, unknown>)[sym],
        objRefMap,
        depth + 1,
      );
    }

    return c as T;
  }

  // The four below record their clone in `objRefMap` for the same reason the
  // containers above do: a value reached twice must come back as one value
  // twice, not as two copies. Plain objects, arrays, Dates, Maps and Sets
  // already did, so `clone({ a: d, b: d })` held one Date but two regexps.
  // For buffers it decides more than identity — two typed arrays over one
  // `ArrayBuffer` are views of the same memory, and cloning the buffer twice
  // silently broke that, leaving writes through one invisible to the other.
  if (isRegExp(obj)) {
    const regex = new RegExp(obj.source, obj.flags);
    regex.lastIndex = obj.lastIndex;
    objRefMap.set(obj, regex);

    return regex as T;
  }

  if (isArrayBuffer(obj)) {
    const buff = new (ArrayBuffer as ArrayBufferConstructor)(obj.byteLength, {
      maxByteLength: (obj as any).maxByteLength,
    });
    objRefMap.set(obj, buff);
    new Uint8Array(buff).set(new Uint8Array(obj as ArrayBuffer));

    return buff as T;
  }

  if (isTypedArray(obj)) {
    const buff = cloneObj(obj.buffer, objRefMap, depth + 1) as ArrayBufferLike;
    const typed = new (obj.constructor as TypedArrayConstructor)(
      buff,
      obj.byteOffset,
      obj.length,
    );
    objRefMap.set(obj, typed);

    return typed as T;
  }

  if (isDataView(obj)) {
    const buf = cloneObj(obj.buffer, objRefMap, depth + 1) as ArrayBufferLike;
    const view = new DataView(buf, obj.byteOffset, obj.byteLength);
    objRefMap.set(obj, view);

    return view as T;
  }

  return obj as T;
}

/**
 * It deeply clones the given value
 *
 * Own `__proto__`, `constructor` and `prototype` keys are kept as ordinary
 * properties and never change the prototype of the clone.
 *
 * @example
 * const obj1 = {a: 1, b: ['x']}
 * const obj2 = clone(obj1)
 * obj1 === obj2 //=> false
 * obj1.b === obj2.b //=> false
 */
export default function clone<T>(val: T): T {
  const objRefMap = new WeakMap();
  return cloneObj(val, objRefMap, 0);
}
