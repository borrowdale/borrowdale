import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { Random } from '@borrowdale/core/internal';
import { polygonArea } from '../src/polygon.js';
import { voronoiMap } from '../src/voronoi-map.js';

// A 400 by 300 plot, and the README's household budget as values.
const PLOT: Point[] = [[0, 0], [400, 0], [400, 300], [0, 300]];
const WHOLE = 400 * 300;
const BUDGET = [1150, 420, 180, 140, 300, 160, 35, 60];
/** The map of `values` in the plot, from a generator seeded 1. */
const mapOf = (values: readonly number[]) => {
  const random = new Random(1);
  return voronoiMap(values, PLOT, () => random.next());
};
const areaOf = (cell: readonly Point[] | undefined) => (cell === undefined ? 0 : Math.abs(polygonArea(cell)));
/** The cells' areas added up, as a share of the plot. */
const tiled = (values: readonly number[]) => mapOf(values).reduce((sum, cell) => sum + areaOf(cell), 0) / WHOLE;
/** How far all the cells' areas are from their values' shares, added up, as a share of the plot. */
const error = (values: readonly number[]) => {
  const total = values.reduce((sum, value) => sum + value, 0);
  return mapOf(values).reduce((sum, cell, i) => sum + Math.abs(areaOf(cell) / WHOLE - values[i]! / total), 0);
};
// A sliver whose bounding box is two million times its area: random points in the box miss it, so
// each site falls back to a point between the centroid and a corner.
const SLIVER: Point[] = [[0, 0], [1000, 1000], [1000, 1000.001]];
/** How many of the cells of `values` in `polygon` are drawn. */
const drawnIn = (values: readonly number[], polygon: readonly Point[]) => {
  const random = new Random(1);
  return voronoiMap(values, polygon, () => random.next()).filter((cell) => cell !== undefined).length;
};
/** The share of the plot cell `i` takes. */
const shareOf = (values: readonly number[], i: number) => areaOf(mapOf(values)[i]) / WHOLE;

describe('voronoiMap', () => {
  it('tiles the polygon', () => {
    expect(tiled(BUDGET)).toBeCloseTo(1, 12);
  });

  // The README's 1%, as a literal: a changed ratio in the source must turn this red.
  it('brings the cells within 1% of the plot of their shares, all told', () => {
    expect(error(BUDGET)).toBeLessThan(0.01);
  });

  // A value under 1% of the largest counts as 1% of it, a target of 0.01 / 1.01 of the plot, which
  // this map draws at 1.23% of it, within its convergence; with a floor of 0.1% it would draw 0.54%.
  it('draws a value under 1% of the largest at 1% of it', () => {
    expect(shareOf([1, 1e-4], 1)).toBeCloseTo(0.0123, 4);
  });

  it('places the sites inside a polygon too thin to hit at random', () => {
    expect(drawnIn([1, 1], SLIVER)).toBe(2);
  });

  it('gives one value the whole polygon', () => {
    expect(mapOf([5])).toEqual([PLOT]);
  });

  it('gives no values no cells', () => {
    expect(mapOf([])).toEqual([]);
  });

  it('draws the same cells from the same seed', () => {
    expect(mapOf(BUDGET)).toEqual(mapOf(BUDGET));
  });
});
