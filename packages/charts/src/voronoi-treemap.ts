// A Voronoi treemap: each parent's region divided into one cell per child by `voronoiMap`, then each
// child's cell divided in turn, as d3-voronoi-treemap nests its maps. Padding sets each cell in from
// its edges and each region in from its cell, so siblings and a parent's edge are `padding` apart.
import { stableKey, toSeed, type Point } from '@borrowdale/core';
import { Random } from '@borrowdale/core/internal';
import type { Steps } from './drawing.js';
import type { LaidOut } from './hierarchy-geometry.js';
import { insetPolygon } from './polygon.js';
import { voronoiMap } from './voronoi-map.js';

/**
 * The generator that places a parent's sites, seeded by the names on the path to it: never by the
 * chart's `seed`, which changes the strokes and no cell, nor by its place in the walk, so a change
 * inside one branch that keeps its total exactly leaves every other branch's cells where they were.
 */
function generatorOf(names: readonly string[]): () => number {
  const random = new Random(toSeed(stableKey(['voronoi', ...names])));
  return () => random.next();
}

/**
 * The cell drawn for each node below `root` with a value above 0, in the convex `region`; a node whose
 * cell comes out empty, or which padding leaves no room, has none.
 */
export function voronoiTreemap<T extends { name: string }>(root: LaidOut<T>, region: readonly Point[], padding: number, dividing: Steps): Map<LaidOut<T>, readonly Point[]> {
  const cells = new Map<LaidOut<T>, readonly Point[]>();
  /** Divides `node`'s `room` among its children of value above 0, then each child's cell in turn. */
  const divide = (node: LaidOut<T>, room: readonly Point[] | undefined, names: readonly string[]): void => {
    const children = node.children.filter((child) => child.value > 0);
    if (room === undefined || children.length === 0) return;
    const divided = voronoiMap(children.map((child) => child.value), room, generatorOf(names), dividing);
    children.forEach((child, i) => {
      const part = divided[i];
      const cell = part && insetPolygon(part, padding / 2);
      if (cell) cells.set(child, cell);
      divide(child, cell && insetPolygon(cell, padding / 2), [...names, child.item.name]);
    });
  };
  divide(root, insetPolygon(region, padding / 2), []);
  return cells;
}
