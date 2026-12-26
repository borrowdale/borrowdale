import { describe, expect, it } from 'vitest';
import { Budget } from '@borrowdale/core';
import { readPath } from '@borrowdale/core/internal';

const read = (d: string, budget = new Budget(10_000)) => readPath(d, budget);
const HALF_CIRCLE = 'M-10 0 A10 10 0 0 1 10 0 Z';
/** How far each place is from the middle of that circle. */
const radii = (within: number) => read(HALF_CIRCLE)[0]!.flattened(within).map(([x, y]) => Math.sqrt(x * x + y * y));
/** How far the middle of each line between two of them is from the circle. */
const gaps = (within: number) => read(HALF_CIRCLE)[0]!.flattened(within).slice(1, -1)
  .map(([x, y], i, places) => (i === 0 ? 0 : 10 - Math.sqrt(((x + places[i - 1]![0]) / 2) ** 2 + ((y + places[i - 1]![1]) / 2) ** 2)));

describe('readPath', () => {
  it('gives the places of each outline, a closed one back at its start', () => {
    expect(read('M0 0 H10 V10 Z m20 0 l5 0 0 5').map((outline) => outline.flattened(1))).toEqual([[[0, 0], [10, 0], [10, 10], [0, 0]], [[20, 0], [25, 0], [25, 5]]]);
  });

  it('gives the ends of its segments and the control points between them', () => {
    expect(read('M0 0 H10 C10 5 5 10 0 10 Z M1 1').map(({ corners }) => corners())).toEqual([[[0, 0], [10, 0], [10, 5], [5, 10], [0, 10]], [[1, 1]]]);
  });

  it('gives its curves, and its lines as curves with their control points at their ends', () => {
    expect(read('M0 0 H10 C10 5 5 10 0 10 Z M1 1').map(({ curves }) => curves())).toEqual([
      [[[0, 0], [0, 0], [10, 0], [10, 0]], [[10, 0], [10, 5], [5, 10], [0, 10]], [[0, 10], [0, 10], [0, 0], [0, 0]]],
      [],
    ]);
  });

  it('draws curves as lines that stay within a distance of them', () => {
    expect(Math.max(...gaps(1))).toBeLessThan(1);
    expect(Math.max(...gaps(0.01))).toBeLessThan(0.01);
    expect(Math.max(...gaps(1))).toBeGreaterThan(0.01);
    expect(Math.max(...radii(0.01))).toBeCloseTo(10, 1);
  });

  // Three quarters of the way to its control points.
  it('says how far the curves of each outline reach', () => {
    expect(read('M0 0 C0 -40 30 -40 30 0 M50 60 h1 v2').map(({ extent }) => extent)).toEqual([[0, 30, -30, 0], [50, 51, 60, 62]]);
  });

  it('has no outlines for a path of nothing', () => {
    expect(read('')).toEqual([]);
  });

  // No number between the ends of such a curve is written finely enough for lines as near to it as is asked.
  it.each([
    ['a million units out', 'M999999 999999 q-5e-8 5e-8 -1e-7 0 z'],
    ['a hundred thousand units out', 'M1e5 1e5 q-5e-9 5e-9 -1e-8 0 z'],
    ['that is next to nothing', 'M0 0 q5e-161 5e-161 1e-160 0 z'],
  ])('comes to an end for a tiny curve %s', (_, d) => {
    expect(read(d)[0]!.flattened(1e-170).length).toBeGreaterThan(2);
  });

  it('refuses path data that sketch refuses', () => {
    expect(() => read('M0 0 X')).toThrow('Invalid shape: path.d: unexpected "X"');
  });

  it('charges the reading and the lines to the budget', () => {
    const budget = new Budget(10_000);
    const path = read(HALF_CIRCLE, budget);
    const afterReading = budget.spent;
    path[0]!.flattened(0.01);

    expect(afterReading).toBeGreaterThan(10);
    expect(budget.spent).toBeGreaterThan(afterReading);
    expect(() => read(HALF_CIRCLE, new Budget(5))).toThrow('Drawing too complex');
  });
});
