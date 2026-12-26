import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { inShort, meanOf, totalOf } from '../src/totals.js';

const ONE_IN_300 = Array.from({ length: 300 }, (_, i) => (i === 0 ? 1 : 0));

describe('totalOf', () => {
  // One after the other in binary, the first three give 0.30000000000000004, 91.20000000000002 and 0.7999999999999999, and
  // the one of three with 0.2 gives 0.25.
  it.each<[values: number[], total: number]>([
    [[0.1, 0.2], 0.3],
    [[15.4, 68.4, 7.4], 91.2],
    [[0.7, 0.1], 0.8],
    [[0.1, 0.2, -0.3], 0],
    [[1.5, 2.25], 3.75],
    [[1e15, 0.25], 1000000000000000.2],
    [[1e15, 0.2, -1e15], 0.2],
    [[123456789012345, 987654321098765], 1111111110111110],
    [[], 0],
  ])('adds %j to %d', (values, total) => {
    expect(totalOf(values)).toBe(total);
  });

  // More decimals than can be written out are left as they are.
  it('adds the smallest of numbers', () => {
    expect(totalOf([1e-200, 2e-200])).toBe(3e-200);
  });
});

describe('meanOf', () => {
  // In binary, the three of 0.1 give 0.09999999999999999, and the sum of the last is not 25.09.
  it.each<[values: number[], mean: number]>([
    [[1, 2], 1.5],
    [[1, 1, 2], 1.33333333333333],
    [[999_999_999_999_999, 999_999_999_999_997], 999_999_999_999_998],
    [[0.1, 0.1, 0.1], 0.1],
    [[9.88, 7, 8.21], 8.36333333333333],
  ])('gives %j as %d', (values, mean) => {
    expect(meanOf(values)).toBe(mean);
  });
});

describe('inShort', () => {
  it.each<[values: number[], written: number]>([
    [[1, 1, 2], 1.33],
    [[4.5, 4.7, 5.1], 4.767],
    [[-1, -1, -2], -1.33],
    [[12_345, 12_346, 12_346], 12_345.67],
    [ONE_IN_300, 0.00333],
    [[0, 0, 0], 0],
  ])('writes the mean of %j as %d', (values, written) => {
    expect(inShort(meanOf(values), values)).toBe(written);
  });
});
