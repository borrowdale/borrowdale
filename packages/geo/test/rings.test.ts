import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { gridOver, stepsBetween } from '../src/rings.js';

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
