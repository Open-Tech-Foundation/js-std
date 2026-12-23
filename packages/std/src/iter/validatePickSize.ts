/** Validates how many items a combination or permutation takes. */
export default function validatePickSize(size: number): void {
  if (!Number.isInteger(size) || size < 0) {
    throw new RangeError('Size must be a non-negative integer.');
  }
}
