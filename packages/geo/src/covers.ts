// What lies on the regions of a map: those as large as their size can reach over one another, and a label has to keep
// clear of all that is drawn after its own region.
import { Steps } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import { reachesInto } from './clip-rectangle.js';
import { extentOf, isWithin, type Rings } from './rings.js';
import type { Frame } from './shapes.js';

// The most edges tried to find room for the labels of a map. One that passes a box at a slant takes many times the work of
// one beyond its sides: together they are a second or two of work at most.
const MOST_TRIED = 20_000_000;

/** Whether a box on a region is covered, for boxes inside `extent`. */
export type Covered = (extent: Frame) => (box: Frame) => boolean;

/** For each region, by its place in the order they are drawn, what covers it. `drawn` holds the areas of each in that order. */
export function coversOf(drawn: readonly (readonly Rings[])[]): (nth: number) => Covered {
  const tried = new Steps(MOST_TRIED, 'edges tried to find room for labels');
  const all = drawn.flatMap((areas, nth) => areas.map((rings) => ({ nth, rings, box: extentOf(rings), edges: rings.reduce((sum, ring) => sum + ring.length, 0) })));
  return (nth) => (extent) => {
    const near = all.filter((area) => area.nth > nth && meet(area.box, extent));
    return (box) => {
      const middle: Point = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
      return near.some((area) => {
        // Looking at its box is work too, where thousands are near.
        tried.take(1);
        if (!meet(area.box, box)) return false;
        tried.take(area.edges);
        return area.rings.some((ring) => reaches(ring, box)) || isWithin(area.rings, middle);
      });
    };
  };
}

/** Whether two boxes share more than an edge. */
const meet = (a: Frame, b: Frame): boolean => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Whether an edge of `ring` reaches into `box`, from outside or wholly within it. */
function reaches(ring: readonly Point[], box: Frame): boolean {
  return ring.some((end, i) => {
    const start = ring.at(i - 1)!;
    // Most edges lie beyond one side, which is far cheaper to tell than where they come in.
    if (Math.max(start[0], end[0]) < box.left || Math.min(start[0], end[0]) > box.right) return false;
    if (Math.max(start[1], end[1]) < box.top || Math.min(start[1], end[1]) > box.bottom) return false;
    return reachesInto(start, end, box);
  });
}
