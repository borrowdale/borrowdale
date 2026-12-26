import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { gridOver, largestOf, stepsBetween } from '../src/rings.js';

describe('the places tried across a region', () => {
  // Worked out in another order, one of them or more would differ in the last digit. That digit decides which of two places
  // as far from the centre a label takes.
  it('lie at equal steps, to the last digit', () => {
    expect(stepsBetween(2, 9, 6)).toEqual([3.166666666666667, 4.333333333333334, 5.5, 6.666666666666667, 7.833333333333333]);
  });

  it('come row by row, none of them on the edge', () => {
    expect(gridOver({ left: 0, top: 0, right: 3, bottom: 6 }, 3)).toEqual([[1, 2], [2, 2], [1, 4], [2, 4]]);
  });
});

const SMALL: Point[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const LARGE: Point[] = [[0, 0], [2, 0], [2, 2], [0, 2]];
// As large, and wound the other way.
const TURNED = [...LARGE].reverse();
const ringOf = ({ ring }: { ring: Point[] }) => ring;

describe('the largest of rings', () => {
  it.each([
    ['whichever way it is wound', [{ name: 'small', ring: SMALL }, { name: 'turned', ring: TURNED }], 'turned'],
    ['the first of those as large', [{ name: 'small', ring: SMALL }, { name: 'large', ring: LARGE }, { name: 'turned', ring: TURNED }], 'large'],
  ])('is found, %s', (_, items, name) => {
    expect(largestOf(items, ringOf).name).toBe(name);
  });
});
