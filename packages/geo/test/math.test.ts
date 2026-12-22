// Importing the guard makes every unportable Math function throw, so these run on the stroke engine's own.
import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { asin, atan, HALF_PI, tan } from '../src/math.js';

// The values are those of Node.js's Math.asin, Math.atan and Math.tan.
describe('trigonometry', () => {
  it.each([
    [0, 0],
    [0.5, 0.5235987755982989],
    [-0.8, -0.9272952180016123],
    [1 - 1e-12, 1.5707949125969767],
    [1, 1.5707963267948966],
  ])('takes the arc sine of %d', (x, expected) => {
    expect(asin(x)).toBeCloseTo(expected, 15);
  });

  // Rounding can take the length of a unit vector past 1.
  it('takes a number past 1 or -1 for 1 or -1', () => {
    expect(asin(1 + 1e-15)).toBe(HALF_PI);
    expect(asin(-1 - 1e-15)).toBe(-HALF_PI);
  });

  it('takes an arc tangent', () => {
    expect(atan(2)).toBeCloseTo(1.1071487177940904, 15);
    expect(atan(-1e9)).toBeCloseTo(-1.5707963257948967, 15);
  });

  it('takes a tangent', () => {
    expect(tan(1)).toBeCloseTo(1.5574077246549023, 14);
    expect(tan(-0.3)).toBeCloseTo(-0.30933624960962325, 15);
  });
});
