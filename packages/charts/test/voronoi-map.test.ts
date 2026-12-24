import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { Random } from '@borrowdale/core/internal';
import { Steps } from '../src/drawing.js';
import { polygonArea } from '../src/polygon.js';
import { fixOverweighted, overweighted, voronoiMap, type Site } from '../src/voronoi-map.js';

// A 400 by 300 plot, and the README's household budget as values.
const PLOT: Point[] = [[0, 0], [400, 0], [400, 300], [0, 300]];
const WHOLE = 400 * 300;
const BUDGET = [1150, 420, 180, 140, 300, 160, 35, 60];
/** The map of `values` in `polygon`, the plot unless given, from a generator seeded 1. */
const mapOf = (values: readonly number[], polygon: readonly Point[] = PLOT) => {
  const random = new Random(1);
  return voronoiMap(values, polygon, () => random.next(), new Steps(Infinity, 'pairs'));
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
const drawnIn = (values: readonly number[], polygon: readonly Point[]) => mapOf(values, polygon).filter((cell) => cell !== undefined).length;
/** The share of the plot cell `i` takes. */
const shareOf = (values: readonly number[], i: number) => areaOf(mapOf(values)[i]) / WHOLE;
// 20 values from 1 to 1/400, which take all 50 rounds and fix overweighted sites on the way.
const SKEWED = Array.from({ length: 20 }, (_, i) => 1 / (i + 1) ** 2);
/**
 * `count` sites in a row, 1 apart, at height `y`, the first weighted 1e6: fixing them takes
 * count × (count − 1) / 2 fixes, each lifting the next site to just below its neighbour.
 */
const row = (count: number, y: number): Site[] => Array.from({ length: count }, (_, i) => ({ x: i, y, weight: i === 0 ? 1e6 : 0, target: 0 }));
// Rows 2,000 apart never meet, so their fixes add up: 990 + 10, and then 1 more.
const THOUSAND_FIXES = () => [...row(45, 0), ...row(5, 2000)];
const ONE_FIX_MORE = () => [...row(45, 0), ...row(5, 2000), ...row(2, 4000)];
/** The first overweighted pair left after one pass of fixes. */
const leftOver = (sites: Site[]) => {
  fixOverweighted(sites);
  return overweighted(sites);
};
// Weighted 5,000,000.1, as in a region about 10,000 units across, the heavier site's weight rounds
// away a margin of 1e-10.
const MILLIONS = [{ x: 0, y: 0, weight: 5000000.1, target: 0 }, { x: 1.9235384061671346, y: 0, weight: 0, target: 0 }];
const LIGHT = { x: 0, y: 0, weight: 0, target: 0 };
const HEAVY = { x: 1, y: 0, weight: 5, target: 0 };

describe('voronoiMap', () => {
  it('tiles the polygon', () => {
    expect(tiled(BUDGET)).toBeCloseTo(1, 12);
  });

  // The README's 1%, as a literal: a changed ratio in the source must turn this red.
  it('brings the cells within 1% of the plot of their shares, all told', () => {
    expect(error(BUDGET)).toBeLessThan(0.01);
  });

  // A value under 1% of the largest counts as 1% of it, so it is drawn exactly as a value of 1% is.
  it('draws a value under 1% of the largest at 1% of it', () => {
    expect(shareOf([1, 1e-4], 1)).toBe(shareOf([1, 0.01], 1));
    expect(shareOf([1, 1e-4], 1)).not.toBe(shareOf([1, 0.015], 1));
  });

  it('draws both cells of a polygon too thin to hit at random', () => {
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

  // The whole iteration pinned: moving, weighting, damping, flickering and fixing all change it.
  it('ends 50 rounds of skewed values this far off their shares', () => {
    expect(error(SKEWED)).toBe(0.07436049520537495);
  });
});

describe('overweighted sites', () => {
  it('fixes 1,000 overweighted sites in a pass', () => {
    expect(leftOver(THOUSAND_FIXES())).toBeUndefined();
  });

  it('stops a pass at 1,000 fixes', () => {
    expect(leftOver(ONE_FIX_MORE())).toEqual([{ x: 0, y: 4000, weight: 1e6, target: 0 }, { x: 1, y: 4000, weight: 0, target: 0 }, 1]);
  });

  it('fixes a pair weighted in millions in one pass', () => {
    expect(leftOver(MILLIONS)).toBeUndefined();
  });

  it('names the heavier site of a pair first, whichever comes first', () => {
    expect(overweighted([LIGHT, HEAVY])).toEqual([HEAVY, LIGHT, 1]);
  });
});
