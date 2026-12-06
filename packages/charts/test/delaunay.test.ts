import { describe, expect, it } from 'vitest';
import { Delaunator } from '../src/delaunator.js';
import { Delaunay, Voronoi } from '../src/delaunay.js';
import { orient2d } from '../src/orient.js';

// Every expected value below, except for points on one line, was computed once with d3-delaunay
// 6.0.6, which bundles delaunator 5.1.0 unchanged, and robust-predicates 3.0.3, on the same points,
// and pinned as a literal.
type Points = readonly (readonly [number, number])[];
const POINTS: Points = [[12, 8], [25, 41], [33, 17], [47, 52], [52, 29], [61, 9], [68, 44], [74, 24], [86, 55], [91, 13]];
const BOUNDS = [0, 0, 100, 60] as const;
const LINE: Points = [[10, 10], [20, 20], [30, 30], [40, 40]];
const NEAR_VERTICAL = [[[100, 0], [100, 14.999999999999988], [0, 15.000000000000014], [0, 0]], [[100, 14.999999999999988], [100, 45.00000000000001], [0, 44.999999999999986], [0, 15.000000000000014]], [[100, 45.00000000000001], [100, 60], [0, 60], [0, 44.999999999999986]]];
const flat = (points: Points) => new Float64Array(points.flat());
const triangulation = new Delaunator(flat(POINTS));
const diagramOf = (points: Points) => new Voronoi(new Delaunay(flat(points)), BOUNDS);
const cellsOf = (points: Points) => {
  const diagram = diagramOf(points);
  return points.map((_, i) => diagram.cellPolygon(i));
};
// More than delaunator's insertion-sort cut-off of 20, so its partition sort runs.
const THIRTY: Points = Array.from({ length: 30 }, (_, i) => [(i * 37) % 101, (i * 61) % 59] as const);
const diagram = diagramOf(POINTS);
const CELLS = [
  [[0, 0], [27.857142857142854, 0], [17.125, 25.041666666666664], [0, 31.787878787878785]],
  [[0, 60], [0, 31.787878787878785], [17.125, 25.041666666666664], [37.02173913043478, 31.67391304347826], [40.029411764705884, 38.44117647058823], [29.25, 60]],
  [[43.285714285714285, 0], [47.5655737704918, 14.979508196721312], [37.02173913043478, 31.67391304347826], [17.125, 25.041666666666664], [27.857142857142854, 0]],
  [[29.25, 60], [40.029411764705884, 38.44117647058823], [55.10722347629797, 41.71896162528216], [62.07142857142858, 60]],
  [[61.84177215189874, 21.40379746835443], [64.2439024390244, 31.973170731707317], [55.10722347629797, 41.71896162528216], [40.029411764705884, 38.44117647058823], [37.02173913043478, 31.67391304347826], [47.5655737704918, 14.979508196721312]],
  [[77.46666666666667, 0], [76.28140703517587, 8.889447236180905], [61.84177215189874, 21.40379746835443], [47.5655737704918, 14.979508196721312], [43.285714285714285, 0]],
  [[64.2439024390244, 31.973170731707317], [84.07511737089202, 37.92253521126761], [70.58333333333333, 60], [62.07142857142858, 60], [55.10722347629797, 41.71896162528216]],
  [[61.84177215189874, 21.40379746835443], [76.28140703517587, 8.889447236180905], [92.86570561456753, 34.519726858877085], [84.07511737089202, 37.92253521126761], [64.2439024390244, 31.973170731707317]],
  [[100, 60], [70.58333333333333, 60], [84.07511737089202, 37.92253521126761], [92.86570561456753, 34.519726858877085], [100, 35.36904761904762]],
  [[100, 0], [100, 35.36904761904762], [92.86570561456753, 34.519726858877085], [76.28140703517587, 8.889447236180905], [77.46666666666667, 0]],
];
const CELL_CASES = CELLS.map((cell, i) => [i, cell] as const);
const SEGMENTS = [
  [61.84177215189874, 21.40379746835443, 64.2439024390244, 31.973170731707317],
  [61.84177215189874, 21.40379746835443, 76.28140703517587, 8.889447236180905],
  [61.84177215189874, 21.40379746835443, 47.5655737704918, 14.979508196721312],
  [64.2439024390244, 31.973170731707317, 55.10722347629797, 41.71896162528216],
  [64.2439024390244, 31.973170731707317, 84.07511737089202, 37.92253521126761],
  [47.5655737704918, 14.979508196721312, 43.285714285714285, 0],
  [47.5655737704918, 14.979508196721312, 37.02173913043478, 31.67391304347826],
  [55.10722347629797, 41.71896162528216, 40.029411764705884, 38.44117647058823],
  [55.10722347629797, 41.71896162528216, 62.07142857142858, 60],
  [92.86570561456753, 34.519726858877085, 76.28140703517587, 8.889447236180905],
  [92.86570561456753, 34.519726858877085, 84.07511737089202, 37.92253521126761],
  [40.029411764705884, 38.44117647058823, 37.02173913043478, 31.67391304347826],
  [70.58333333333333, 60, 84.07511737089202, 37.92253521126761],
  [37.02173913043478, 31.67391304347826, 17.125, 25.041666666666664],
  [27.857142857142854, 0, 17.125, 25.041666666666664],
  [76.28140703517587, 8.889447236180905, 77.46666666666667, 0],
  [17.125, 25.041666666666664, 0, 31.787878787878785],
  [40.029411764705884, 38.44117647058823, 29.25, 60],
  [92.86570561456753, 34.519726858877085, 100, 35.36904761904762],
];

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

describe('Voronoi diagram', () => {
  it.each(CELL_CASES)('clips the cell of point %i as d3-delaunay does', (i, cell) => {
    expect(diagram.cellPolygon(i)).toEqual(cell);
  });

  it('clips the edges between the cells as d3-delaunay does', () => {
    expect(diagram.edges()).toEqual(SEGMENTS);
  });

  it('gives a single point the whole box', () => {
    expect(cellsOf([[30, 20]])).toEqual([[[100, 0], [100, 60], [0, 60], [0, 0]]]);
  });

  it('splits the box between two points along their bisector', () => {
    expect(cellsOf([[25, 30], [75, 30]])).toEqual([[[0, 60], [0, 0], [50, 0], [50, 60]], [[100, 0], [100, 60], [50, 60], [50, 0]]]);
  });

  // Points on one line have no triangles. d3 moves them off the line by a hundred-millionth of its
  // length; here each takes the strip between the bisectors with its neighbours, exactly.
  it('gives points on one line a strip each', () => {
    expect(cellsOf(LINE)).toEqual([[[30, 0], [0, 30], [0, 0]], [[30, 0], [50, 0], [0, 50], [0, 30]], [[50, 0], [70, 0], [10, 60], [0, 60], [0, 50]], [[70, 0], [100, 0], [100, 60], [10, 60]]]);
  });

  // d3's nudge leaves these, 0.35 units apart, with the middle cell over the whole box. The
  // bisectors fall at 7.925 and 8.275, to the rounding of the doubles.
  it('gives points under a unit apart on one line a strip each', () => {
    expect(cellsOf([[7.75, 40.5], [8.1, 40.5], [8.45, 40.5]])).toEqual([[[7.925, 0], [7.925000000000011, 60], [0, 60], [0, 0]], [[7.925, 0], [8.274999999999999, 0], [8.274999999999991, 60], [7.925000000000011, 60]], [[8.274999999999999, 0], [100, 0], [100, 60], [8.275000000000006, 60]]]);
  });

  // Rounding puts the middle point a hair to the right; ordered by x, it would come last and its strip
  // would overlap the first point's. Along the line they run by y.
  it('orders points on a nearly vertical line along it', () => {
    expect(cellsOf([[50, 0], [50.00000000000001, 30], [50, 60]])).toEqual(NEAR_VERTICAL);
  });

  it('draws the bisectors between points on one line as the edges between their cells', () => {
    expect(diagramOf(LINE).edges()).toEqual([[30, 0, 0, 30], [50, 0, 0, 50], [70, 0, 10, 60]]);
  });

  // On a level line each bisector is upright, parallel to the box's sides.
  it('draws upright bisectors between points on a level line', () => {
    expect(diagramOf([[10, 30], [50, 30], [90, 30]]).edges()).toEqual([[30, 0, 30, 60], [70, 0, 70, 60]]);
  });

  it('joins points on one line each to the next', () => {
    expect(diagramOf(LINE).delaunay.innerEdges()).toEqual([[10, 10, 20, 20], [20, 20, 30, 30], [30, 30, 40, 40]]);
  });

  it('gives points on one line the ends of the line as their hull', () => {
    expect(diagramOf(LINE).delaunay.hullPolygon()).toEqual([[10, 10], [40, 40]]);
  });

  it('gives a duplicate point no cell', () => {
    expect(cellsOf([[30, 20], [60, 40], [30, 20]])).toEqual([[[0, 60], [0, 0], [65, 0], [45, 30], [25, 60]], [[100, 0], [100, 60], [25, 60], [45, 30], [65, 0]], undefined]);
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
