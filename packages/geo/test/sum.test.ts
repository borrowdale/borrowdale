import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { Sum } from '../src/sum.js';

function total(values: readonly number[]): number {
  const sum = new Sum();
  for (const value of values) sum.add(value);
  return sum.value();
}

// The totals are those of d3-array 3.2.4's Adder.
describe('Sum', () => {
  // A partial sum of 0 in between must not hide the 1e-20.
  it('rounds by what is left over however the numbers cancel', () => {
    expect(total([1e16, 0.25, 1e-20, 0.75])).toBe(10000000000000002);
  });

  it('is 0 before anything is added', () => {
    expect(total([])).toBe(0);
  });

  // Added in turn, these give 0.6000000000000001, 0.9999999999999999, 0 and 0.
  it.each([
    [[0.1, 0.2, 0.3], 0.6],
    [[0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1], 1],
    [[1e16, 1, -1e16], 1],
    [[1e308, 1, -1e308], 1],
  ])('adds %j without losing the small ones', (values, expected) => {
    expect(total(values)).toBe(expected);
  });

  // 1e16 + 1 is halfway between two numbers: what is left over decides.
  it.each([
    [[1e16, 1], 1e16],
    [[1e16, 1, -1e-16], 1e16],
    [[1e16, 1, 1e-16], 10000000000000002],
    [[-1e16, -1, -1e-16], -10000000000000002],
  ])('rounds %j once, at the end', (values, expected) => {
    expect(total(values)).toBe(expected);
  });
});
