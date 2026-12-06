import { describe, expect, it } from 'vitest';
import { Delaunator } from '../src/delaunator.js';
import { Delaunay } from '../src/delaunay.js';
import { orient2d } from '../src/orient.js';

// The triangulations and orientations below were computed once with d3-delaunay 6.0.6, which bundles
// delaunator 5.1.0 unchanged, and robust-predicates 3.0.3, on the same points, and pinned as
// literals. Points on or a hair off one line, and the small triangle, are this package's own cases.
type Points = readonly (readonly [number, number])[];
const POINTS: Points = [[12, 8], [25, 41], [33, 17], [47, 52], [52, 29], [61, 9], [68, 44], [74, 24], [86, 55], [91, 13]];
const LINE: Points = [[10, 10], [20, 20], [30, 30], [40, 40]];
// The middle point 3e-13 off the line through the others: flat, to a ten-billionth of its length.
const OFF_LINE: Points = [[40, 40], [200, 200.0000000000003], [360, 360]];
// A right triangle 4e-6 across: small, but not flat.
const SMALL: Points = [[200, 200], [200.000004, 200], [200, 200.000004]];
// The middle point 1e-6 off the line, three billionths of the distance from the first: not flat.
const JUST_OFF: Points = [[40, 40], [200, 200.000001], [360, 360]];
// Rounding puts the middle point a hair to the right; ordered by x, it would come last.
const NEAR_VERTICAL: Points = [[10, 0], [10.00000000000001, 100], [10, 200]];
const flat = (points: Points) => new Float64Array(points.flat());
const triangulation = new Delaunator(flat(POINTS));
const delaunayOf = (points: Points) => new Delaunay(flat(points));
// More than delaunator's insertion-sort cut-off of 20, so its partition sort runs.
const THIRTY: Points = Array.from({ length: 30 }, (_, i) => [(i * 37) % 101, (i * 61) % 59] as const);

describe('Delaunay triangulation', () => {
  it('joins the points in the triangles delaunator joins', () => {
    expect(Array.from(triangulation.triangles)).toEqual([4, 7, 5, 4, 6, 7, 5, 2, 4, 4, 3, 6, 8, 9, 7, 7, 9, 5, 1, 3, 4, 3, 8, 6, 6, 8, 7, 2, 1, 4, 5, 0, 2, 2, 0, 1]);
  });

  it('pairs each half-edge with its twin as delaunator does', () => {
    expect(Array.from(triangulation.halfedges)).toEqual([5, 17, 8, 11, 26, 0, 32, 29, 2, 19, 23, 3, -1, 15, 25, 13, -1, 1, -1, 9, 28, -1, 24, 10, 22, 14, 4, 35, 20, 7, -1, 33, 6, 31, -1, 27]);
  });

  it('triangulates thirty points as delaunator does', () => {
    expect(Array.from(new Delaunator(flat(THIRTY)).triangles)).toEqual([15, 7, 12, 7, 4, 12, 15, 10, 7, 15, 18, 10, 4, 9, 12, 4, 1, 9, 17, 20, 12, 12, 20, 15, 15, 23, 18, 20, 23, 15, 18, 13, 10, 5, 2, 10, 10, 2, 7, 7, 2, 4, 4, 2, 1, 9, 17, 12, 18, 21, 13, 26, 21, 18, 1, 6, 9, 9, 14, 17, 23, 26, 18, 13, 5, 10, 6, 14, 9, 21, 16, 13, 13, 8, 5, 26, 29, 21, 21, 24, 16, 29, 24, 21, 1, 3, 6, 6, 11, 14, 25, 20, 17, 25, 28, 20, 20, 28, 23, 23, 28, 26, 26, 28, 29, 22, 25, 17, 16, 8, 13, 3, 11, 6, 14, 22, 17, 11, 22, 14, 24, 19, 16, 16, 19, 8, 29, 27, 24, 24, 27, 19, 1, 0, 3, 3, 0, 11]);
  });

  it('walks the hull of thirty points as delaunator does', () => {
    expect(Array.from(new Delaunator(flat(THIRTY)).hull)).toEqual([1, 0, 11, 22, 25, 28, 29, 27, 19, 8, 5, 2]);
  });

  it('walks the hull as delaunator does', () => {
    expect(Array.from(triangulation.hull)).toEqual([5, 0, 1, 3, 8, 9]);
  });

  // A second copy of a point joins no triangle.
  it('leaves a duplicate point out of every triangle', () => {
    expect(Array.from(new Delaunator(flat([[0, 0], [10, 0], [0, 10], [10, 0]])).triangles)).toEqual([0, 2, 1]);
  });
});

describe('points on one line', () => {
  it('joins points on one line each to the next', () => {
    expect(delaunayOf(LINE).innerEdges()).toEqual([[10, 10, 20, 20], [20, 20, 30, 30], [30, 30, 40, 40]]);
  });

  it('gives points on one line the ends of the line as their hull', () => {
    expect(delaunayOf(LINE).hullPolygon()).toEqual([[10, 10], [40, 40]]);
  });

  it('joins points on a nearly vertical line in order along it', () => {
    expect(delaunayOf(NEAR_VERTICAL).innerEdges()).toEqual([[10, 0, 10.00000000000001, 100], [10.00000000000001, 100, 10, 200]]);
  });

  it('joins points a hair off a line each to the next', () => {
    expect(delaunayOf(OFF_LINE).innerEdges()).toEqual([[40, 40, 200, 200.0000000000003], [200, 200.0000000000003, 360, 360]]);
  });

  it('gives points a hair off a line the ends of the line as their hull', () => {
    expect(delaunayOf(OFF_LINE).hullPolygon()).toEqual([[40, 40], [360, 360]]);
  });

  it('keeps points just over a ten-billionth off a line a triangle', () => {
    expect(delaunayOf(JUST_OFF).hullPolygon()).toEqual([[200, 200.000001], [360, 360], [40, 40]]);
  });

  // d3's absolute test takes a triangle this small for a flat one.
  it('keeps a small triangle a triangle', () => {
    expect(delaunayOf(SMALL).hullPolygon()).toEqual([[200, 200], [200, 200.000004], [200.000004, 200]]);
  });
});

// Points this close to a line make the plain cross product round to the wrong sign or to 0. Points
// exactly on a line give -0, as robust-predicates negates its exact 0.
const ORIENT: readonly (readonly [Parameters<typeof orient2d>, number])[] = [
  [[0.5, 0.5, 12, 12, 24, 24], -0],
  [[0.5000000000000001, 0.5, 12, 12, 24, 24], 1.3322676295501878e-15],
  [[0.5, 0.5000000000000001, 12, 12, 24, 24], -1.3322676295501878e-15],
  [[0.5000000000000001, 0.5000000000000001, 17.3, 17.3, 24.000000000000004, 24.000000000000004], -0],
  [[0, 0, 1, 0, 0, 1], -1],
];

describe('orient2d', () => {
  it.each(ORIENT)('decides %j exactly', (points, expected) => {
    expect(orient2d(...points)).toBe(expected);
  });
});
