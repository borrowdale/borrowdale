import type { FontFile } from './types.js';

// Two searches, each halving the longer list of its caller: measuring looks for the few characters of a
// label in a font's many ranges, and embedding looks for a font's ranges among all the characters of a
// document.

type Ranges = FontFile['ranges'];

/**
 * A test of whether the ranges hold a code point. Ranges that ascend without overlapping, as a
 * generated font lists them, are searched by halving, so a long list costs little for each character.
 * Any other list is read through.
 */
export function rangeTest(ranges: Ranges): (codePoint: number) => boolean {
  const ascending = ranges.every(([first], index) => index === 0 || first > ranges[index - 1]![1]);
  if (!ascending) {
    return (codePoint) => ranges.some(([first, last]) => codePoint >= first && codePoint <= last);
  }
  return (codePoint) => {
    const at = firstWhere(ranges.length, (index) => ranges[index]![1] >= codePoint);
    return at < ranges.length && ranges[at]![0] <= codePoint;
  };
}

/** Whether the ranges, in any order, hold any of the code points, which must ascend. */
export function holdAny(ranges: Ranges, codePoints: readonly number[]): boolean {
  return ranges.some(([first, last]) => {
    const at = firstWhere(codePoints.length, (index) => codePoints[index]! >= first);
    return at < codePoints.length && codePoints[at]! <= last;
  });
}

// The first index below `length` at which `reached` holds, or `length`. Once it holds, it must hold at
// every later index too.
function firstWhere(length: number, reached: (index: number) => boolean): number {
  let [low, high] = [0, length];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (reached(middle)) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }
  return low;
}
