import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { hatchable } from '../src/palette.js';
import { clipHalfPlane, grownBy, insetPolygon, polygonArea, polygonCentroid, polygonContains, spanAt, thickness } from '../src/polygon.js';

// The area, centroid and containment below were computed once with d3-polygon 3.0.2 on the same
// pentagon, and pinned as literals.
const PENTAGON: Point[] = [[0, 0], [10, 0], [10, 5], [4, 8], [0, 5]];
const SQUARE: Point[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
// A right triangle 4e-6 across, 200 units out: its area is 8e-12 and its centroid a third of the way
// along its legs, where d3's sums from the origin give -1.0913936421275139e-11 and (182.2, 182.2).
const FAR: Point[] = [[200, 200], [200.000004, 200], [200, 200.000004]];
/** A square of side `side`, its thickness half its side. */
const squareOf = (side: number): Point[] => [[0, 0], [side, 0], [side, side], [0, side]];

describe('d3-polygon helpers', () => {
  it('measures a signed area as d3-polygon does', () => {
    expect(polygonArea(PENTAGON)).toBe(-65);
  });

  it('keeps the area of a small polygon far from the origin', () => {
    expect(polygonArea(FAR)).toBe(-7.999999959603883e-12);
  });

  it('finds the centroid of a small polygon far from the origin', () => {
    expect(polygonCentroid(FAR)).toEqual([200.00000133333333, 200.00000133333333]);
  });

  it('finds the centroid d3-polygon finds', () => {
    expect(polygonCentroid(PENTAGON)).toEqual([4.923076923076923, 3.3076923076923075]);
  });

  it.each([
    [[5, 4], true],
    [[4, 7.9], true],
    [[9, 7], false],
    [[-1, 2], false],
  ] as const)('says whether %j is inside as d3-polygon does', (point, inside) => {
    expect(polygonContains(PENTAGON, point)).toBe(inside);
  });
});

describe('clipHalfPlane', () => {
  it('keeps the part where a · p ≤ c', () => {
    expect(clipHalfPlane(SQUARE, [1, 0], 4)).toEqual([[0, 0], [4, 0], [4, 10], [0, 10]]);
  });

  // Two corners lie on the line x + y = 10, each beside one outside it: each is kept once.
  it('keeps a corner on the line once', () => {
    expect(clipHalfPlane(SQUARE, [1, 1], 10)).toEqual([[0, 0], [10, 0], [0, 10]]);
  });

  it('keeps a polygon wholly inside', () => {
    expect(clipHalfPlane(SQUARE, [1, 0], 20)).toEqual(SQUARE);
  });

  it('leaves nothing of a polygon wholly outside', () => {
    expect(clipHalfPlane(SQUARE, [1, 0], -1)).toBeUndefined();
  });

  // A line along an edge leaves the edge, which has no area.
  it('leaves nothing where only an edge touches', () => {
    expect(clipHalfPlane(SQUARE, [1, 0], 0)).toBeUndefined();
  });

  // Three corners lie on the line, so they are kept, but they have no area between them.
  it('leaves nothing where an edge of three corners touches', () => {
    expect(clipHalfPlane([[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]], [0, 1], 0)).toBeUndefined();
  });
});

describe('insetPolygon', () => {
  // The corners come out in the order the clipping meets them, turning the same way as the square.
  it('moves each edge in by the distance', () => {
    expect(insetPolygon(SQUARE, 1)).toEqual([[1, 9], [1, 1], [9, 1], [9, 9]]);
  });

  // The corners run the other way round, so the edges' outward side flips with them.
  it('moves each edge of a polygon turning the other way in by the distance', () => {
    expect(insetPolygon([[0, 0], [0, 10], [10, 10], [10, 0]], 1)).toEqual([[9, 1], [1, 1], [1, 9], [9, 9]]);
  });

  it('leaves nothing once the edges meet', () => {
    expect(insetPolygon(SQUARE, 5)).toBeUndefined();
  });

  it('keeps the polygon as it is at a distance of 0', () => {
    expect(insetPolygon(PENTAGON, 0)).toEqual(PENTAGON);
  });
});

describe('spanAt and thickness', () => {
  it('spans the whole of a level side', () => {
    expect(spanAt([[2, 0], [6, 0], [4, 5]], 0)).toEqual([2, 6]);
  });

  it('runs across the pentagon at a height', () => {
    expect(spanAt(PENTAGON, 6.5)).toEqual([2, 7]);
  });

  it('has no span above the pentagon', () => {
    expect(spanAt(PENTAGON, 9)).toBeUndefined();
  });

  // Twice the area over the perimeter: about the width of a thin strip.
  it('measures a 10 by 1 strip as 10/11 thick', () => {
    expect(thickness([[0, 0], [10, 0], [10, 1], [0, 1]])).toBe(10 / 11);
  });
});

// The default gap between hachure lines is 4 units, and a square of side 8 is 4 thick.
describe('hatchable', () => {
  it('hatches a polygon as thick as the gap between hachure lines', () => {
    expect(hatchable(squareOf(8))).toBe(true);
  });

  it('outlines a polygon thinner than the gap', () => {
    expect(hatchable(squareOf(7.9))).toBe(false);
  });
});

describe('grownBy', () => {
  // Ten times as long as it is high: each side moves out as far, not only the ends.
  it.each([
    ['clockwise', [[0, 0], [10, 0], [10, 1], [0, 1]], [[-0.5, -0.5], [10.5, -0.5], [10.5, 1.5], [-0.5, 1.5]]],
    ['counter-clockwise', [[0, 1], [10, 1], [10, 0], [0, 0]], [[-0.5, 1.5], [10.5, 1.5], [10.5, -0.5], [-0.5, -0.5]]],
  ] as [string, Point[], Point[]][])('moves every side of a polygon listed %s out by the distance', (_, polygon, grown) => {
    expect(grownBy(polygon, 0.5, 2)).toEqual(grown);
  });

  // Its sides would meet 50 units past the tip at the right.
  it('moves a sharp corner out no farther than the most', () => {
    expect(grownBy([[0, -1], [100, 0], [0, 1]], 0.5, 2)[1]).toEqual([102, 0]);
  });

  it('leaves corners that are all at one point where they are', () => {
    expect(grownBy([[3, 4], [3, 4], [3, 4]], 0.5, 2)).toEqual([[3, 4], [3, 4], [3, 4]]);
  });
});
