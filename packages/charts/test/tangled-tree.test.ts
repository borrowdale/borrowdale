import type { Point } from '@borrowdale/core';
import { describe, expect, it } from 'vitest';
import type { CheckedEdge } from '../src/graph-series.js';
import { bendsOf, crossings, curve, levelsOf, orderLevels } from '../src/tangled-tree.js';

const edgesOf = (pairs: readonly [number, number][]): CheckedEdge[] =>
  pairs.map(([source, target], i) => ({ source, target, value: undefined, path: `data[${i}]` }));

// A chain 0 → 1 → 2 → 4 with a short cut 0 → 2 and a second root 3 → 2: node 2 is two levels down by
// its longest path, though one edge reaches it from level 0.
const CHAIN = edgesOf([[0, 1], [1, 2], [0, 2], [3, 2], [2, 4]]);

// Two levels where one barycentre sort raises the crossings: the top level is nodes 0 to 4; the lower
// one starts as nodes 5, 6, 7 and 8 (found by a search of small graphs).
const WORSENED = edgesOf([[1, 6], [3, 8], [1, 7], [1, 8], [2, 7], [0, 5], [4, 8], [0, 6], [4, 6], [2, 8]]);
const WORSENED_LEVELS = [0, 0, 0, 0, 0, 1, 1, 1, 1];
// Each node's place in its level: as given, and after sorting the lower level by its parents' mean place.
const GIVEN_PLACES = [0, 1, 2, 3, 4, 0, 1, 2, 3];
const SORTED_PLACES = [0, 1, 2, 3, 4, 0, 2, 1, 3];
/** The crossings of an ordering of the levels of `edges`. */
function crossingsOf(edges: readonly CheckedEdge[], levelOf: readonly number[], levels: readonly number[][]): number {
  const place: number[] = [];
  for (const level of levels) level.forEach((node, i) => (place[node] = i));
  return crossings(edges, levelOf, place);
}

// Three levels of five, where the sweeps reach 2 crossings and the last of them ends with 3 (found by a
// search of small graphs, comparing the best ordering kept with the last).
const OSCILLATING = edgesOf([
  [0, 5], [1, 5], [1, 6], [4, 7], [4, 8], [3, 8], [3, 9], [0, 9], [7, 10], [7, 11], [9, 12], [7, 13], [9, 13], [6, 14], [7, 14],
]);
const OSCILLATING_LEVELS = levelsOf(15, OSCILLATING);

// Nodes 2 and 3 each have parents 0 and 1, so their barycentres tie; given in either order.
const TIE = edgesOf([[0, 2], [1, 2], [0, 3], [1, 3]]);
const TIE_SWAPPED = edgesOf([[0, 3], [1, 3], [0, 2], [1, 2]]);

// A → B → C with a short cut A → C, on a plot 100 across, each level one node in the middle; and an
// edge from node 0, left of the middle, two levels down to node 4, past a level of four nodes.
const SHORTCUT = edgesOf([[0, 1], [1, 2], [0, 2]]);
const SHORTCUT_PLACES: Point[] = [[50, 0], [50, 10], [50, 20]];
const PAST_FOUR = edgesOf([[0, 4]]);
const PAST_FOUR_LEVELS = [[0, 1], [2, 3, 5, 6], [4]];
const PAST_FOUR_PLACES: Point[] = [[25, 0], [75, 0], [12.5, 10], [37.5, 10], [50, 20], [62.5, 10], [87.5, 10]];
// A → B → C → D with short cuts A → C, B → D and A → D, each level one node in the middle of 300.
const NESTED = edgesOf([[0, 1], [1, 2], [2, 3], [0, 2], [1, 3], [0, 3]]);
const NESTED_PLACES: Point[] = [[150, 0], [150, 10], [150, 20], [150, 30]];
// One edge from node 0 to node 2 past node 1: a little off its way, and well clear of it.
const PAST_ONE = edgesOf([[0, 2]]);
const BESIDE: Point[] = [[50, 0], [45, 10], [50, 20]];
const CLEAR: Point[] = [[10, 0], [30, 10], [90, 20]];
// An edge from node 0 three levels down to node 3, its curve a third of the way along at node 1's level,
// where it passes 10.3 across from node 1 (a straight line would pass 18.1 from it), and clear of node 2.
const PAST_TWO = edgesOf([[0, 3]]);
const A_THIRD_ALONG: Point[] = [[0, 0], [8, 10], [30, 20], [90, 30]];
/** A point as it is, across then along. */
const unprojected = (point: Point): Point => point;

describe('tangled tree layout', () => {
  it('puts each node one level past its deepest parent, a root at level 0', () => {
    expect(levelsOf(5, CHAIN)).toEqual([0, 1, 2, 0, 3]);
  });

  it('counts two edges between the same adjacent levels whose ends lie in opposite orders as a crossing', () => {
    expect(crossings(WORSENED, WORSENED_LEVELS, GIVEN_PLACES)).toBe(6);
    expect(crossings(WORSENED, WORSENED_LEVELS, SORTED_PLACES)).toBe(7);
  });

  it('keeps the ordering with the fewest crossings, never one with more than the given order', () => {
    expect(crossingsOf(WORSENED, WORSENED_LEVELS, orderLevels(9, WORSENED, WORSENED_LEVELS))).toBeLessThanOrEqual(6);
  });

  it('keeps the best ordering seen, though the last sweep ends with more crossings', () => {
    expect(crossingsOf(OSCILLATING, OSCILLATING_LEVELS, orderLevels(15, OSCILLATING, OSCILLATING_LEVELS))).toBe(2);
  });

  it('bends an edge that would pass right over a node it skips toward the middle, 36 units a level skipped, at most two thirds of the least spacing', () => {
    expect(bendsOf(SHORTCUT, [0, 1, 2], [[0], [1], [2]], SHORTCUT_PLACES, 100)).toEqual([0, 0, -36]);
    expect(bendsOf(PAST_FOUR, [0, 0, 1, 1, 2, 1, 1], PAST_FOUR_LEVELS, PAST_FOUR_PLACES, 100)).toEqual([50 / 3]);
    expect(bendsOf(NESTED, [0, 1, 2, 3], [[0], [1], [2], [3]], NESTED_PLACES, 300)).toEqual([0, 0, 0, -36, -36, -72]);
  });

  it('bends an edge that would pass near a node it skips away from it, and leaves one that passes clear straight', () => {
    expect(bendsOf(PAST_ONE, [0, 1, 2], [[0], [1], [2]], BESIDE, 100)).toEqual([36]);
    expect(bendsOf(PAST_ONE, [0, 1, 2], [[0], [1], [2]], CLEAR, 100)).toEqual([0]);
    expect(bendsOf(PAST_TWO, [0, 1, 2, 3], [[0], [1], [2], [3]], A_THIRD_ALONG, 100)).toEqual([200 / 3]);
  });

  it("draws an edge as a cubic curve whose control points lie at the middle of the flow, moved aside by the bend", () => {
    expect(curve([50, 0], [50, 100], -36, unprojected)).toEqual({ kind: 'path', d: 'M50 0 C14 50 14 50 50 100' });
  });

  it('keeps nodes whose barycentres tie in their given order, whatever the order of their edges', () => {
    expect(orderLevels(4, TIE, [0, 0, 1, 1])).toEqual([[0, 1], [2, 3]]);
    expect(orderLevels(4, TIE_SWAPPED, [0, 0, 1, 1])).toEqual([[0, 1], [2, 3]]);
  });
});
