import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { polygonArea, type Segment } from '../src/polygon.js';
import { edgesBetween, powerDiagram, type PowerSite } from '../src/power-diagram.js';

type Points = readonly (readonly [number, number])[];
const BOX: Point[] = [[0, 0], [100, 0], [100, 60], [0, 60]];
const PLOT: Point[] = [[0, 0], [400, 0], [400, 400], [0, 400]];
const sitesOf = (points: Points, weight = 0) => points.map(([x, y]) => ({ x, y, weight }));
/** The cells of points of equal weight: their Voronoi diagram. */
const cellsOf = (points: Points, box: readonly Point[] = BOX) => powerDiagram(sitesOf(points), box).map((cell) => cell?.corners);
const areasOf = (points: Points, box: readonly Point[]) => cellsOf(points, box).map((cell) => Math.abs(polygonArea(cell!)));
/** The corners and the edges' numbers of each cell of `sites` in the box. */
const cornersOf = (sites: readonly PowerSite[]) => powerDiagram(sites, BOX).map((cell) => cell?.corners);
/** The edges between the cells of points of equal weight in `box`. */
const meshOf = (points: Points, box: readonly Point[] = BOX) => edgesBetween(powerDiagram(sitesOf(points), box), box);
const sidesOf = (sites: readonly PowerSite[]) => powerDiagram(sites, BOX).map((cell) => cell?.sides);
/** Corners rounded to 1e-9 and sorted, so cells cut in another order, from another corner, compare. */
const rounded = (value: number) => Math.round(value * 1e9) / 1e9;
const cornerSet = (cell: readonly Point[] | undefined) => cell!.map(([x, y]) => [rounded(x), rounded(y)]).sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
/** Segments with their ends in order, rounded, sorted. */
const segmentSet = (segments: readonly Segment[]) => segments
  .map(([x0, y0, x1, y1]) => (x0 < x1 || (x0 === x1 && y0 <= y1) ? [x0, y0, x1, y1] : [x1, y1, x0, y0]).map(rounded))
  .sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]! || a[3]! - b[3]!);

// The cells and edges of these points were computed once with d3-delaunay 6.0.6 in the same box and
// pinned as literals.
const POINTS: Points = [[12, 8], [25, 41], [33, 17], [47, 52], [52, 29], [61, 9], [68, 44], [74, 24], [86, 55], [91, 13]];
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
] as const;
const CELL_CASES = CELLS.map((cell, i) => [i, cell] as const);
const SEGMENTS: Segment[] = [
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
const LINE: Points = [[10, 10], [20, 20], [30, 30], [40, 40]];
// d3-delaunay moves points on one line off it by a hundred-millionth of its length, which leaves
// these, 0.35 units apart, with the middle cell over the whole box.
const CLOSE: Points = [[7.75, 40.5], [8.1, 40.5], [8.45, 40.5]];
// d3-delaunay takes both of these for a line and gives overlapping cells: the middle point 3e-13 off
// the line through the others, and a right triangle 4e-6 across.
const OFF_LINE: Points = [[40, 40], [200, 200.0000000000003], [360, 360]];
const SMALL: Points = [[200, 200], [200.000004, 200], [200, 200.000004]];
const SQUARE: Point[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
// Four cells meet at each of the four corners inside this grid, where rounding leaves an edge a few
// units in the last place long between two cells that only touch.
const GRID: Points = [[20, 20], [20, 50.3], [20, 80.6], [50.3, 20], [50.3, 50.3], [50.3, 80.6], [80.6, 20], [80.6, 50.3], [80.6, 80.6]];
// The two nearer points' cells meet along an edge (a² − b²) / a long, a = 10 and b = 9.99992: about
// 1.6e-4, a millionth of the box's width and height added up, and real.
const RHOMBUS: Points = [[40, 30], [60, 30], [50, 20.00008], [50, 39.99992]];

describe('Voronoi diagram', () => {
  it.each(CELL_CASES)('cuts the cell of point %i as d3-delaunay does, to 1e-9', (i, cell) => {
    expect(cornerSet(cellsOf(POINTS)[i])).toEqual(cornerSet(cell));
  });

  it('draws each edge between two cells once, as d3-delaunay does, to 1e-9', () => {
    expect(segmentSet(meshOf(POINTS))).toEqual(segmentSet(SEGMENTS));
  });

  it('gives a single point the whole box', () => {
    expect(cellsOf([[30, 20]])).toEqual([BOX]);
  });

  it('splits the box between two points along their bisector', () => {
    expect(cellsOf([[25, 30], [75, 30]])).toEqual([[[0, 0], [50, 0], [50, 60], [0, 60]], [[50, 0], [100, 0], [100, 60], [50, 60]]]);
  });

  it('gives points on one line a strip each', () => {
    expect(cellsOf(LINE)).toEqual([[[0, 30], [0, 0], [30, 0]], [[0, 50], [0, 30], [30, 0], [50, 0]], [[0, 50], [50, 0], [70, 0], [10, 60], [0, 60]], [[70, 0], [100, 0], [100, 60], [10, 60]]]);
  });

  // The bisectors fall at 7.925 and 8.275, to the rounding of the doubles.
  it('gives points under a unit apart on one line a strip each', () => {
    expect(cellsOf(CLOSE)).toEqual([[[0, 0], [7.925, 0], [7.925000000000011, 60], [0, 60]], [[7.925, 0], [8.274999999999999, 0], [8.274999999999991, 60], [7.925000000000011, 60]], [[8.275, 0], [100, 0], [100, 60], [8.275000000000006, 60]]]);
  });

  // The bisectors of y = x at 120 and 280 cut off corners of 28,800 square units.
  it('gives points a hair off a line their strips', () => {
    expect(areasOf(OFF_LINE, PLOT)).toEqual([28800.00000000004, 102400, 28799.999999999964]);
  });

  // The bisectors x = 200.000002, y = 200.000002 and y = x: a quarter of the plot and two halves of
  // the rest.
  it('gives a triangle a few millionths across its cells', () => {
    expect(areasOf(SMALL, PLOT)).toEqual([40000.0008, 59999.999599999996, 59999.999599999996]);
  });

  it('cuts strips on a box 10,000 across', () => {
    expect(areasOf([[0, 0], [5000, 5000.000000000001], [10000, 10000]], [[0, 0], [10000, 0], [10000, 10000], [0, 10000]])).toEqual([12500000.000000002, 75000000, 12499999.999999998]);
  });

  it('draws the bisectors between points on one line as the edges between their cells', () => {
    expect(meshOf(LINE)).toEqual([[30, 0, 0, 30], [50, 0, 0, 50], [70, 0, 10, 60]]);
  });

  // On a level line each bisector is upright, parallel to the box's sides.
  it('draws upright bisectors between points on a level line', () => {
    expect(meshOf([[10, 30], [50, 30], [90, 30]])).toEqual([[30, 0, 30, 60], [70, 0, 70, 60]]);
  });

  // The bisector runs through two corners of the square: the edge between them lies on it, reached
  // from outside the half-plane without a crossing.
  it('draws the edge along a bisector through two corners', () => {
    expect(meshOf([[25, 75], [75, 25]], SQUARE)).toEqual([[0, 0, 100, 100]]);
  });

  it('draws the 12 edges of a 3 by 3 grid, and none a rounding error long', () => {
    expect(meshOf(GRID, SQUARE)).toHaveLength(12);
  });

  it('keeps an edge a millionth of the box\'s width and height long', () => {
    expect(meshOf(RHOMBUS)).toHaveLength(5);
  });

  it('gives a second copy of a point no cell', () => {
    expect(cellsOf([[30, 20], [60, 40], [30, 20]])).toEqual([[[0, 0], [65, 0], [25, 60], [0, 60]], [[65, 0], [100, 0], [100, 60], [25, 60]], undefined]);
  });
});

describe('power diagram', () => {
  // Weighted 1,000, the first site's bisector moves 1,000 / (2 × 50) = 10 towards the second.
  it('gives the heavier site more of the space between two', () => {
    expect(cornersOf([{ x: 25, y: 30, weight: 1000 }, { x: 75, y: 30, weight: 0 }])).toEqual([[[0, 0], [60, 0], [60, 60], [0, 60]], [[60, 0], [100, 0], [100, 60], [60, 60]]]);
  });

  it('gives a site outweighed everywhere no cell', () => {
    expect(cornersOf([{ x: 25, y: 30, weight: 0 }, { x: 75, y: 30, weight: 1e6 }])).toEqual([undefined, BOX]);
  });

  it('gives the lighter of two sites in one place no cell', () => {
    expect(cornersOf([{ x: 25, y: 30, weight: 5 }, { x: 25, y: 30, weight: 0 }])).toEqual([BOX, undefined]);
  });

  it('numbers each edge by the site across it, and the box edges -1', () => {
    expect(sidesOf(sitesOf([[25, 30], [75, 30]]))).toEqual([[-1, -1, 1, -1], [0, -1, -1, -1]]);
  });
});
