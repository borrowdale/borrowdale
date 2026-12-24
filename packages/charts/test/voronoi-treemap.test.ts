import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartSpec } from '@borrowdale/charts';
import type { Point } from '@borrowdale/core';
import { Steps } from '../src/drawing.js';
import { cellLabel } from '../src/hierarchy.js';
import { placed, type LaidOut } from '../src/hierarchy-geometry.js';
import { voronoiTreemap } from '../src/voronoi-treemap.js';
import { branches, many, TREE, written } from './support/hierarchy.js';
import { firstPath, laying, pathCounts, placesOf, titles } from './support/layout.js';

// Every Voronoi treemap here is 400 by 300, its legend left out.
function treemap(data: object, options: object = {}, chart: object = {}): ChartSpec {
  return { width: 400, height: 300, legend: 'none', series: [{ type: 'hierarchy', name: 'H', display: 'voronoi', data, ...options }], ...chart } as ChartSpec;
}
/** Branch A, whose parent A1 has leaves of `values` and A2 two of 5, beside a branch B of three leaves. */
const branchesOf = (values: readonly number[]) => ({
  name: 'root',
  children: [
    { name: 'A', children: [{ name: 'A1', children: values.map((value, i) => ({ name: `a${i}`, value })) }, { name: 'A2', children: [{ name: 'b0', value: 5 }, { name: 'b1', value: 5 }] }] },
    { name: 'B', children: [{ name: 'B1', value: 7 }, { name: 'B2', value: 4 }, { name: 'B3', value: 9 }] },
  ],
});
const ZEROS_AND_THREE = { name: 'root', children: [{ name: 'branch', children: [...Array.from({ length: 101 }, (_, i) => ({ name: `z${i}`, value: 0 })), { name: 'a', value: 1 }, { name: 'b', value: 2 }, { name: 'c', value: 3 }] }] };
const ALONE = { name: 'root', children: [{ name: 'A', value: 2 }, { name: 'B', value: 1 }] };
/** One leaf, A, in a chart `height` tall. */
const lone = (height: number) => treemap({ name: 'root', children: [{ name: 'A', value: 1 }] }, {}, { height });

interface Item { name: string; value: number; children: Item[] }
const node = (name: string, value: number, children: Item[] = []): Item => ({ name, value, children });
const RECT: Point[] = [[0, 0], [100, 0], [100, 60], [0, 60]];
/** The cells of `root` in RECT, by name. */
const cellsByName = (root: Item, padding = 0) => new Map([...voronoiTreemap(placed(root, false), RECT, padding, new Steps(Infinity, 'pairs'))]
  .map(([laid, cell]: [LaidOut<Item>, readonly Point[]]) => [laid.item.name, cell]));
/** The smallest box around a cell: left, top, right, bottom. */
const boundsOf = (cell: readonly Point[] | undefined) => [
  Math.min(...cell!.map(([x]) => x)), Math.min(...cell!.map(([, y]) => y)), Math.max(...cell!.map(([x]) => x)), Math.max(...cell!.map(([, y]) => y)),
];
// A parent with one leaf: each cell is its room, so only padding sets them in.
const NESTED = node('root', 1, [node('A', 1, [node('a', 1)])]);
/** A branch named `name` of three leaves, beside a branch Q. */
const namedBranch = (name: string) => node('root', 12, [node(name, 6, [node('x', 1), node('y', 2), node('z', 3)]), node('Q', 6)]);
/** A branch named `name` whose one child M holds three leaves, beside a branch Q. */
const namedGrandparent = (name: string) => node('root', 12, [node(name, 6, [node('M', 6, [node('x', 1), node('y', 2), node('z', 3)])]), node('Q', 6)]);
const WITH_ZERO = { name: 'root', children: [{ name: 'A', value: 2 }, { name: 'B', value: 1 }, { name: 'Z', value: 0 }] };

describe('Voronoi treemap', () => {
  it('names each node below the root in a tooltip', () => {
    expect(titles(layoutChart(treemap(TREE)))).toEqual(['A: 83', 'A › A3: 31', 'A › A1: 30', 'A › A2: 22', 'B: 11', 'B › B1: 7', 'B › B2: 4', 'C: 4']);
  });

  // A leaf's mark holds its hatched cell, of two paths, and its name, which has none.
  it('outlines a parent and hatches its leaves', () => {
    expect(pathCounts(layoutChart(treemap(TREE)), 'A: 83')).toEqual([1]);
    expect(pathCounts(layoutChart(treemap(TREE)), 'A › A3: 31')).toEqual([2, 0]);
  });

  it('writes no name over a parent, and writes its leaves\' names', () => {
    expect(written(treemap(TREE))).not.toContain('A');
    expect(written(treemap(TREE))).toContain('A3');
  });

  // A leaf of 0 has no tooltip and takes no room: its sibling is drawn as if it were alone.
  it('draws nothing for a leaf of 0, and gives it no room', () => {
    expect(titles(layoutChart(treemap(WITH_ZERO)))).toEqual(['A: 2', 'B: 1']);
    expect(placesOf(layoutChart(treemap(WITH_ZERO)), 'A')).toHaveLength(1);
    expect(placesOf(layoutChart(treemap(WITH_ZERO)), 'A')).toEqual(placesOf(layoutChart(treemap(ALONE)), 'A'));
  });

  it('keeps every tooltip when padding leaves the cells no room', () => {
    expect(titles(layoutChart(treemap(TREE, { padding: 50 })))).toEqual(['A: 83', 'A › A3: 31', 'A › A1: 30', 'A › A2: 22', 'B: 11', 'B › B1: 7', 'B › B2: 4', 'C: 4']);
  });

  // The cells come from a generator of their own, seeded alike for every chart.
  it('places the cells alike whatever the chart seed', () => {
    expect(placesOf(layoutChart(treemap(TREE, {}, { seed: 1 })), 'A1')).toHaveLength(1);
    expect(placesOf(layoutChart(treemap(TREE, {}, { seed: 1 })), 'A1')).toEqual(placesOf(layoutChart(treemap(TREE, {}, { seed: 'another' })), 'A1'));
  });

  // Each parent's sites come from a generator of its own. Drawn from one generator for the whole
  // tree, A1's third leaf would take more of its numbers and move every site of branch B.
  it('keeps other branches in place when one changes inside, its total unchanged', () => {
    expect(placesOf(layoutChart(treemap(branchesOf([5, 5]))), 'B3')).toHaveLength(1);
    expect(placesOf(layoutChart(treemap(branchesOf([5, 5]))), 'B3')).toEqual(placesOf(layoutChart(treemap(branchesOf([4, 3, 3]))), 'B3'));
  });

  // The README: siblings, and a parent's edge and its children, are `padding` apart.
  it('sets a parent padding in from the plot, and its children padding in from it', () => {
    expect(boundsOf(cellsByName(NESTED, 10).get('A'))).toEqual([10, 10, 90, 50]);
    expect(boundsOf(cellsByName(NESTED, 10).get('a'))).toEqual([20, 20, 80, 40]);
  });

  // The names on the path seed a parent's sites, so a renamed parent's children move.
  it('places a renamed parent\'s children afresh', () => {
    expect(boundsOf(cellsByName(namedBranch('P')).get('x'))).not.toEqual(boundsOf(cellsByName(namedBranch('R')).get('x')));
  });

  // Every name on the path counts, not only the parent's own.
  it('places a renamed grandparent\'s grandchildren afresh', () => {
    expect(boundsOf(cellsByName(namedGrandparent('P')).get('x'))).not.toEqual(boundsOf(cellsByName(namedGrandparent('R')).get('x')));
  });

  it('outlines a leaf too thin for hachure lines, and hatches one that is not', () => {
    expect(pathCounts(layoutChart(lone(24)), 'A: 1')).toEqual([1]);
    expect(pathCounts(layoutChart(lone(60)), 'A: 1')).toEqual([2, 0]);
  });

  // A name needs a line of text and INSET above and below it: 39 units tall is a unit short.
  it('writes a leaf\'s name only where a line of it fits', () => {
    expect(placesOf(layoutChart(lone(39)), 'A')).toEqual([]);
    expect(placesOf(layoutChart(lone(40)), 'A')).toHaveLength(1);
  });

  it.each([
    ['a rectangle, INSET in from its sides', [[0, 0], [100, 0], [100, 30], [0, 30]], { box: { left: 2, top: 5, right: 98, bottom: 25 }, start: false }],
    ['a triangle, as wide as its narrower edge', [[0, 0], [100, 0], [50, 60]], { box: { left: 27, top: 10, right: 73, bottom: 30 }, start: false }],
    ['a right triangle, its sloping side on the left', [[100, 0], [100, 60], [0, 60]], { box: { left: 52, top: 30, right: 81.33333333333331, bottom: 50 }, start: false }],
    ['a right triangle, its sloping side on the right', [[0, 0], [100, 60], [0, 60]], { box: { left: 18.66666666666667, top: 30, right: 48, bottom: 50 }, start: false }],
    ['no box in a cell less than a line tall', [[0, 0], [100, 0], [100, 19], [0, 19]], undefined],
  ] as const)('gives a label %s', (_, cell, label) => {
    expect(cellLabel(cell, 20)).toEqual(label);
  });

  it('draws different strokes for a different chart seed', () => {
    expect(firstPath(layoutChart(treemap(TREE, {}, { seed: 1 })), 'A › A1: 30')).not.toBe(firstPath(layoutChart(treemap(TREE, {}, { seed: 'another' })), 'A › A1: 30'));
  });

  it('divides a parent among 100 children', () => {
    expect(laying(treemap(many(100)))).not.toThrow();
  });

  // Children of 0 take no cell, so they do not count.
  it('divides a parent of 101 children of 0 and 3 above', () => {
    expect(laying(treemap(ZEROS_AND_THREE))).not.toThrow();
  });

  it('rejects a parent of 101 children', () => {
    expect(laying(treemap(many(101)))).toThrow('Invalid chart: series[0].data.children[0].children has 101 children above 0: a Voronoi treemap divides a parent among at most 100');
  });

  // The README's measure: 20 branches of 98 leaves, the most nodes 20 equal branches hold, fit an
  // 800 × 600 and a 1600 × 1200 chart. A slow runner takes longer than the default five seconds.
  it.each([[800, 600], [1600, 1200]])('draws 20 branches of 98 leaves on a %i × %i chart', (width, height) => {
    expect(laying(treemap(branches(20, 98), {}, { width, height }))).not.toThrow();
  }, 60_000);

  it('rejects an option of another display', () => {
    expect(laying(treemap(TREE, { tile: 'binary' }))).toThrow('Invalid chart: series[0] has an unknown key, "tile"');
  });
});
