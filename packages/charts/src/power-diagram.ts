// Power diagrams in a convex polygon. Each site's cell is the polygon less the half-plane nearer each
// other site by power, |p − s|² − weight, so with equal weights the diagram is the Voronoi diagram.
// Clipping by every other site needs no circumcentres, which points nearly on one line or very close
// together throw far off. This is the package's own code, and it uses + − × ÷ and Math's exact abs,
// min and max only, so every engine draws the same cells.
import type { Point } from '@borrowdale/core';
import { clipSided, type Segment, type SidedPolygon } from './polygon.js';

/** A point with a weight: the heavier of two sites takes more of the space between them. */
export interface PowerSite {
  readonly x: number;
  readonly y: number;
  readonly weight: number;
}

/** A cell, each edge numbered by the site across it, or -1 on the polygon's own edges. */
export type PowerCell = SidedPolygon;

/** Each site's cell in the convex `polygon`, in order: none where a cell is empty. */
export function powerDiagram(sites: readonly PowerSite[], polygon: readonly Point[]): (PowerCell | undefined)[] {
  const outside = polygon.map(() => -1);
  return sites.map((site, i) => {
    let cell: PowerCell | undefined = { corners: polygon, sides: outside };
    let reach = reachOf(cell.corners, site);
    const cutBy = (j: number): void => {
      if (cell === undefined || j < 0 || j >= sites.length) return;
      const other = sites[j]!;
      const dx = other.x - site.x;
      const dy = other.y - site.y;
      // The bisector by power: (o − s) · (p − s) = h. Taking the differences first keeps it exact for
      // sites a hair apart.
      const squared = dx * dx + dy * dy;
      const h = (squared - other.weight + site.weight) / 2;
      // Two sites in one place: the lighter keeps nothing, and of equal ones the earlier keeps the cell.
      if (squared === 0) {
        if (h < 0 || (h === 0 && j < i)) cell = undefined;
        return;
      }
      // Every corner lies within `reach` of the site, squared, so a bisector further off than that
      // leaves the cell whole. The margin keeps a cut of a rounding error's width.
      if (h > 0 && h * h > squared * reach * (1 + 1e-9)) return;
      const cut = clipSided(cell, [dx, dy], dx * site.x + dy * site.y + h, j);
      if (cut !== undefined && cut !== cell) reach = reachOf(cut.corners, site);
      cell = cut;
    };
    // Sites next to each other in order are often next to each other in space, as data sorted along
    // x is, so the others are taken outwards from this one: the cell shrinks early, and more of the
    // far sites can then be passed over.
    for (let step = 1; step < sites.length; step++) {
      cutBy(i - step);
      cutBy(i + step);
    }
    return cell;
  });
}

/** The squared distance from the site to the furthest corner. */
function reachOf(corners: readonly Point[], { x, y }: PowerSite): number {
  let reach = 0;
  for (const [cx, cy] of corners) reach = Math.max(reach, (cx - x) * (cx - x) + (cy - y) * (cy - y));
  return reach;
}

/**
 * Each edge between two cells once, from the cell of the site that comes first. Where four or more
 * cells meet at a point, rounding leaves edges a few units in the last place long between the cells
 * that only touch there. An edge whose run across and up add up to no more than a billionth of the
 * polygon's width and height is left out: one of those, or a real edge far below a unit.
 */
export function edgesBetween(cells: readonly (PowerCell | undefined)[], polygon: readonly Point[]): Segment[] {
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  const shortest = 1e-9 * (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys));
  return cells.flatMap((cell, i) => (cell === undefined ? [] : cell.corners.flatMap(([x1, y1], k): Segment[] => {
    const [x0, y0] = cell.corners[(k + cell.corners.length - 1) % cell.corners.length]!;
    return cell.sides[k]! > i && Math.abs(x1 - x0) + Math.abs(y1 - y0) > shortest ? [[x0, y0, x1, y1]] : [];
  })));
}
