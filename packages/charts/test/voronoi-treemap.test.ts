import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartSpec } from '@borrowdale/charts';
import { laying, placesOf, shapesOf, titles } from './support/layout.js';

/** How many paths the first shape of the mark titled `title` is drawn with: an outline has one, a hatched shape two. */
const pathsOf = (spec: ChartSpec, title: string) => {
  const [first] = shapesOf(layoutChart(spec), title);
  return first?.kind === 'sketch' ? first.sketch.paths.length : 0;
};
/** Every text drawn: with no legend, the names written in the cells. */
const written = (spec: ChartSpec) => layoutChart(spec).labels;
/** The first path of the first shape of the mark titled `title`. */
const firstPath = (spec: ChartSpec, title: string) => {
  const [first] = shapesOf(layoutChart(spec), title);
  return first?.kind === 'sketch' ? first.sketch.paths[0]!.d : '';
};

// Every Voronoi treemap here is 400 by 300, its legend left out.
function treemap(data: object, options: object = {}, chart: object = {}): ChartSpec {
  return { width: 400, height: 300, legend: 'none', series: [{ type: 'hierarchy', name: 'H', display: 'voronoi', data, ...options }], ...chart } as ChartSpec;
}
const TREE = {
  name: 'root',
  children: [
    { name: 'A', children: [{ name: 'A1', value: 30 }, { name: 'A2', value: 22 }, { name: 'A3', value: 31 }] },
    { name: 'B', children: [{ name: 'B1', value: 7 }, { name: 'B2', value: 4 }] },
    { name: 'C', value: 4 },
  ],
};
/** Branch A, whose parent A1 has leaves of `values` and A2 two of 5, beside a branch B of three leaves. */
const branchesOf = (values: readonly number[]) => ({
  name: 'root',
  children: [
    { name: 'A', children: [{ name: 'A1', children: values.map((value, i) => ({ name: `a${i}`, value })) }, { name: 'A2', children: [{ name: 'b0', value: 5 }, { name: 'b1', value: 5 }] }] },
    { name: 'B', children: [{ name: 'B1', value: 7 }, { name: 'B2', value: 4 }, { name: 'B3', value: 9 }] },
  ],
});
const ALONE = { name: 'root', children: [{ name: 'A', value: 2 }, { name: 'B', value: 1 }] };
const WITH_ZERO = { name: 'root', children: [{ name: 'A', value: 2 }, { name: 'B', value: 1 }, { name: 'Z', value: 0 }] };
/** A root, one branch, and `count` leaves of value 1 below it, which share the branch's paint. */
const many = (count: number) => ({ name: 'root', children: [{ name: 'branch', children: Array.from({ length: count }, (_, i) => ({ name: `n${i}`, value: 1 })) }] });
/** A root and `count` branches of `leaves` leaves each. */
const branches = (count: number, leaves: number) => ({
  name: 'root',
  children: Array.from({ length: count }, (_, branch) => ({ name: `b${branch}`, children: Array.from({ length: leaves }, (_, leaf) => ({ name: `leaf ${branch}-${leaf}`, value: 1 })) })),
});

describe('Voronoi treemap', () => {
  it('names each node below the root in a tooltip', () => {
    expect(titles(layoutChart(treemap(TREE)))).toEqual(['A: 83', 'A › A3: 31', 'A › A1: 30', 'A › A2: 22', 'B: 11', 'B › B1: 7', 'B › B2: 4', 'C: 4']);
  });

  it('outlines a parent and hatches its leaves', () => {
    expect([pathsOf(treemap(TREE), 'A: 83'), pathsOf(treemap(TREE), 'A › A3: 31')]).toEqual([1, 2]);
  });

  it('writes no name over a parent', () => {
    expect(written(treemap(TREE))).not.toContain('A');
  });

  // A leaf of 0 has no tooltip and takes no room: its sibling is drawn as if it were alone.
  it('draws nothing for a leaf of 0, and gives it no room', () => {
    expect(titles(layoutChart(treemap(WITH_ZERO)))).toEqual(['A: 2', 'B: 1']);
    expect(placesOf(layoutChart(treemap(WITH_ZERO)), 'A')).toEqual(placesOf(layoutChart(treemap(ALONE)), 'A'));
  });

  it('keeps every tooltip when padding leaves the cells no room', () => {
    expect(titles(layoutChart(treemap(TREE, { padding: 50 })))).toHaveLength(8);
  });

  // The cells come from a generator of their own, seeded alike for every chart.
  it('places the cells alike whatever the chart seed', () => {
    expect(placesOf(layoutChart(treemap(TREE, {}, { seed: 1 })), 'A1')).toEqual(placesOf(layoutChart(treemap(TREE, {}, { seed: 'another' })), 'A1'));
  });

  // Each parent's sites come from a generator of its own. Drawn from one generator for the whole
  // tree, A1's third leaf would take more of its numbers and move every site of branch B.
  it('keeps other branches in place when one changes inside, its total unchanged', () => {
    expect(placesOf(layoutChart(treemap(branchesOf([5, 5]))), 'B3')).toEqual(placesOf(layoutChart(treemap(branchesOf([4, 3, 3]))), 'B3'));
  });

  it('draws different strokes for a different chart seed', () => {
    expect(firstPath(treemap(TREE, {}, { seed: 1 }), 'A › A1: 30')).not.toBe(firstPath(treemap(TREE, {}, { seed: 'another' }), 'A › A1: 30'));
  });

  it('divides a parent among 100 children', () => {
    expect(laying(treemap(many(100)))).not.toThrow();
  });

  it('rejects a parent of 101 children', () => {
    expect(laying(treemap(many(101)))).toThrow('Invalid chart: series[0].data.children[0].children has 101 children: a Voronoi treemap divides a parent among at most 100');
  });

  // The README's measure: 20 branches of 98 leaves, the most nodes a hierarchy holds in branches of
  // equal size, fit an 800 × 600 chart.
  it('draws 20 branches of 98 leaves on an 800 × 600 chart', () => {
    expect(laying(treemap(branches(20, 98), {}, { width: 800, height: 600 }))).not.toThrow();
  });

  it('rejects an option of another display', () => {
    expect(laying(treemap(TREE, { tile: 'binary' }))).toThrow('Invalid chart: series[0] has an unknown key, "tile"');
  });
});
