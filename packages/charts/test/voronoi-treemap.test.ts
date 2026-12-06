import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartSpec } from '@borrowdale/charts';
import { laying, placesOf, shapesOf, titles } from './support/layout.js';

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

  it('keeps every tooltip when padding leaves the cells no room', () => {
    expect(titles(layoutChart(treemap(TREE, { padding: 50 })))).toHaveLength(8);
  });

  // The cells come from a generator of their own, seeded alike for every chart.
  it('places the cells alike whatever the chart seed', () => {
    expect(placesOf(layoutChart(treemap(TREE, {}, { seed: 1 })), 'A1')).toEqual(placesOf(layoutChart(treemap(TREE, {}, { seed: 'another' })), 'A1'));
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
