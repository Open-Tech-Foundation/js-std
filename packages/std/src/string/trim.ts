/**
 * Removes leading and trailing whitespace or specified characters from string.
 *
 * @example
 *
 * trim('  abc  ') //=> 'abc'
 *
 * trim('-_-abc-_-', '_-') //=> 'abc'
 */
export default function trim(str: string, chars?: string): string {
  if (chars === undefined) {
    return str.trim();
  }

  const drop = new Set(chars);
  const points = Array.from(str);
  let start = 0;
  let end = points.length;

  while (start < end && drop.has(points[start])) {
    start++;
  }

  while (end > start && drop.has(points[end - 1])) {
    end--;
  }

  return points.slice(start, end).join('');
}
