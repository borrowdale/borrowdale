import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FontFile } from '@borrowdale/text';
import { holdAny, rangeTest } from '../src/ranges.js';

type Ranges = FontFile['ranges'];

// Each list with the code points from 0 to 12 that it holds, written out by hand.
const lists: { name: string; ranges: Ranges; held: number[] }[] = [
  { name: 'one code point', ranges: [[4, 4]], held: [4] },
  { name: 'ranges in order', ranges: [[1, 2], [5, 8], [10, 10]], held: [1, 2, 5, 6, 7, 8, 10] },
  { name: 'ranges side by side', ranges: [[1, 2], [3, 4]], held: [1, 2, 3, 4] },
  { name: 'ranges out of order', ranges: [[10, 10], [1, 2], [5, 8]], held: [1, 2, 5, 6, 7, 8, 10] },
  { name: 'ranges that overlap', ranges: [[1, 4], [3, 6], [9, 9]], held: [1, 2, 3, 4, 5, 6, 9] },
  { name: 'a range that starts where another ends', ranges: [[1, 3], [3, 5]], held: [1, 2, 3, 4, 5] },
  { name: 'a range inside another', ranges: [[1, 7], [2, 3], [9, 10]], held: [1, 2, 3, 4, 5, 6, 7, 9, 10] },
  { name: 'the same range twice', ranges: [[2, 3], [2, 3]], held: [2, 3] },
];
const codePoints = Array.from({ length: 13 }, (_, codePoint) => codePoint);

/** The code points from 0 to 12 that the ranges hold, each looked for alone. */
const foundAlone = (ranges: Ranges) => codePoints.filter((codePoint) => holdAny(ranges, [codePoint]));

describe('the ranges of a font file', () => {
  it.each(lists)('hold exactly the code points written for them: $name', ({ ranges, held }) => {
    expect(codePoints.filter(rangeTest(ranges))).toEqual(held);
  });

  it.each(lists)('hold any of a list of one code point exactly where they hold it: $name', ({ ranges, held }) => {
    expect(foundAlone(ranges)).toEqual(held);
  });

  it('hold any of several code points when one of them, first, middle or last, is in a range', () => {
    expect(holdAny([[5, 8]], [5, 20, 30])).toBe(true);
    expect(holdAny([[5, 8]], [1, 8, 30])).toBe(true);
    expect(holdAny([[5, 8]], [1, 2, 6])).toBe(true);
  });

  it('hold none of several code points that lie before, between and after them', () => {
    expect(holdAny([[5, 8], [12, 14]], [1, 4, 9, 11, 15])).toBe(false);
    expect(holdAny([[5, 8]], [])).toBe(false);
  });
});

// Reading past the end of a list would find these.
describe('the ranges of a font file, with numbers on Object.prototype', () => {
  beforeEach(() => {
    Object.defineProperty(Object.prototype, '1', { value: [9, 9], configurable: true, writable: true });
    Object.defineProperty(Object.prototype, '2', { value: 6, configurable: true, writable: true });
  });

  afterEach(() => {
    Reflect.deleteProperty(Object.prototype, '1');
    Reflect.deleteProperty(Object.prototype, '2');
  });

  it('hold no code point that only Object.prototype would add', () => {
    expect(rangeTest([[1, 2]])(9)).toBe(false);
    expect(holdAny([[5, 8]], [1, 2])).toBe(false);
  });
});
