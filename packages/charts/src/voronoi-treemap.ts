// A Voronoi treemap: each parent's region divided into one cell per child by `voronoiMap`, then each
// child's cell divided in turn, as d3-voronoi-treemap nests its maps. Padding sets each cell in from
// its edges and each region in from its cell, so siblings and a parent's edge are `padding` apart.
import type { Point } from '@borrowdale/core';
import { Random } from '@borrowdale/core/internal';
import type { LaidOut } from './hierarchy-geometry.js';
import { eachBefore } from './hierarchy-walk.js';
import { insetPolygon } from './polygon.js';
import { voronoiMap } from './voronoi-map.js';

/**
 * The treemap's generator always starts from this seed, so a tree's cells depend on its values alone:
 * the chart's `seed` changes the strokes and never moves a cell.
 */
const VORONOI_SEED = 1;

/**
 * The cell drawn for each node below `root` with a value above 0, in the convex `region`; a node whose
 * cell comes out empty, or which padding leaves no room, has none. Parents are divided each before
 * their children, all from one generator.
 */
export function voronoiTreemap<T>(root: LaidOut<T>, region: readonly Point[], padding: number): Map<LaidOut<T>, Point[]> {
  const random = new Random(VORONOI_SEED);
  const next = (): number => random.next();
  const cells = new Map<LaidOut<T>, Point[]>();
  const rooms = new Map<LaidOut<T>, Point[] | undefined>([[root, insetPolygon(region, padding / 2)]]);
  eachBefore(root, (node) => {
    const room = rooms.get(node);
    const children = node.children.filter((child) => child.value > 0);
    if (room === undefined || children.length === 0) return;
    const divided = voronoiMap(children.map((child) => child.value), room, next);
    children.forEach((child, i) => {
      const part = divided[i];
      const cell = part && insetPolygon(part, padding / 2);
      if (cell) cells.set(child, cell);
      rooms.set(child, cell && insetPolygon(cell, padding / 2));
    });
  });
  return cells;
}
