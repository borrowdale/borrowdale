// Rings on the drawing: the box round them, their middle, and what lies inside them.
import { polygonCentroid, polygonContains } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import type { Frame } from './shapes.js';

/** The rings of an area on the drawing, its holes among them: a place is in it where an odd number of them run round it. */
export type Rings = readonly (readonly Point[])[];

/** The box round every point of `rings`. */
export function extentOf(rings: Rings): Frame {
  const extent: Frame = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const [x, y] of rings.flat()) {
    extent.left = Math.min(extent.left, x);
    extent.top = Math.min(extent.top, y);
    extent.right = Math.max(extent.right, x);
    extent.bottom = Math.max(extent.bottom, y);
  }
  return extent;
}

/**
 * The centre of mass of a ring, which reaches `extent`. That of a ring that crosses itself can lie outside the ring's
 * box, or nowhere: the middle of the box will do then.
 */
export function centreOf(ring: readonly Point[], { left, top, right, bottom }: Frame): Point {
  const [x, y] = polygonCentroid(ring);
  return x >= left && x <= right && y >= top && y <= bottom ? [x, y] : [(left + right) / 2, (top + bottom) / 2];
}

// Where the lines run that `insideOf` tries across a ring, as shares of its height. At one alone a ring can be next to
// nothing wide, as where a line runs out of it and back.
const ACROSS = [1 / 2, 1 / 4, 3 / 4];

/** A place well inside a ring of so much height, clear of its edge: the middle of the widest stretch on those lines. */
export function insideOf(ring: readonly Point[], { top, bottom }: Frame): Point {
  let [place, widest]: [Point, number] = [ring[0]!, 0];
  for (const share of ACROSS) {
    const y = top + share * (bottom - top);
    const edges: number[] = [];
    let [x0, y0] = ring.at(-1)!;
    for (const [x1, y1] of ring) {
      if (y1 > y !== y0 > y) edges.push(((x0 - x1) * (y - y1)) / (y0 - y1) + x1);
      [x0, y0] = [x1, y1];
    }
    edges.sort((a, b) => a - b);
    for (let i = 1; i < edges.length; i += 2) {
      const width = edges[i]! - edges[i - 1]!;
      if (width > widest) [place, widest] = [[edges[i - 1]! + width / 2, y], width];
    }
  }
  return place;
}

/** The places of a grid of so many steps across a box and down it, row by row, none of them on its edge. */
export const gridOver = ({ left, top, right, bottom }: Frame, steps: number): Point[] =>
  Array.from({ length: (steps - 1) * (steps - 1) }, (_, i) => [
    left + ((1 + (i % (steps - 1))) * (right - left)) / steps, top + ((1 + Math.floor(i / (steps - 1))) * (bottom - top)) / steps,
  ]);

/** `places` from the nearest to `centre` to the farthest, those as far away as each other in the order given. */
export function nearestFirst(places: readonly Point[], centre: Point): Point[] {
  const away = ([x, y]: Point): number => (x - centre[0]) * (x - centre[0]) + (y - centre[1]) * (y - centre[1]);
  return [...places].sort((a, b) => away(a) - away(b));
}

/** Whether `place` is in an area. */
export const isWithin = (rings: Rings, place: Point): boolean => rings.filter((ring) => polygonContains(ring, place)).length % 2 === 1;
