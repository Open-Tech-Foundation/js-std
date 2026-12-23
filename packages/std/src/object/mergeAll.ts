import isArray from '../types/isArray';
import isPlainObject from '../types/isPlainObject';
import isUnsafeKey from './isUnsafeKey';
import { checkDepth } from './maxDepth';
import merge, { createMergeTarget, type IterableObj } from './merge';

/**
 * Deeply merges all the given objects or arrays.
 *
 * @example
 *
 * mergeAll([{a: 1}, {b: 2}]) //=> {a: 1, b: 2}
 *
 * mergeAll([[1], [2]]) //=> [1, 2]
 */
function deepMerge(acc: IterableObj, cur: IterableObj, depth = 0) {
  checkDepth(depth, 'mergeAll');

  for (const [key, val] of Object.entries(cur)) {
    if (isUnsafeKey(key)) {
      continue;
    }
    if (isArray(val) && isArray(acc[key])) {
      acc[key] = (acc[key] as unknown[]).concat(val);
    } else if (isPlainObject(val) && isPlainObject(acc[key])) {
      acc[key] = deepMerge(
        acc[key] as IterableObj,
        val as IterableObj,
        depth + 1,
      );
    } else if (isPlainObject(val)) {
      // Copied, not shared: a later source merges into this object, and would
      // otherwise write through to the one the caller passed in.
      acc[key] = deepMerge(
        createMergeTarget(val),
        val as IterableObj,
        depth + 1,
      );
    } else {
      acc[key] = val;
    }
  }

  for (const sym of Object.getOwnPropertySymbols(cur)) {
    const val = cur[sym];
    if (isArray(val) && isArray(acc[sym])) {
      acc[sym] = (acc[sym] as unknown[]).concat(val);
    } else if (isPlainObject(val) && isPlainObject(acc[sym])) {
      acc[sym] = deepMerge(
        acc[sym] as IterableObj,
        val as IterableObj,
        depth + 1,
      );
    } else if (isPlainObject(val)) {
      // Copied, not shared: a later source merges into this object, and would
      // otherwise write through to the one the caller passed in.
      acc[sym] = deepMerge(
        createMergeTarget(val),
        val as IterableObj,
        depth + 1,
      );
    } else {
      acc[sym] = val;
    }
  }

  return acc;
}

export default function mergeAll(
  ...objs: (Record<string, unknown> | unknown[])[]
): Record<string, unknown> | unknown[] {
  const filteredObjs = objs.filter((o) => isArray(o) || isPlainObject(o));

  if (filteredObjs.length === 0) {
    return {};
  }

  return filteredObjs.reduce((acc: IterableObj, cur, i) => {
    if (i === 0) {
      return merge(
        createMergeTarget(cur as object) as object,
        cur as object,
      ) as IterableObj;
    }

    if (isArray(acc) && isArray(cur)) {
      return (acc as unknown[]).concat(cur) as unknown as IterableObj;
    }

    if (isArray(acc) || isArray(cur)) {
      const target = isArray(acc)
        ? Object.fromEntries(Object.entries(acc))
        : merge(createMergeTarget(acc as object) as object, acc as object);
      return deepMerge(target as IterableObj, cur as IterableObj);
    }

    return deepMerge(acc, cur as IterableObj);
  }, {} as IterableObj);
}
