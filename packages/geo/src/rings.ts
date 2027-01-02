// Rings on the drawing: the box round them, their middle, and what lies inside them.
import { polygonArea, polygonCentroid, polygonContains } from '@borrowdale/charts/internal';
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

/** The one of `items` whose ring is the largest, the first of those as large. Each is measured once: a map can cut one outline into thousands. */
export function largestOf<T>(items: readonly T[], ringOf: (item: T) => readonly Point[]): T {
  return items.map((item) => [item, Math.abs(polygonArea(ringOf(item)))] as const).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** How far across the edges of a ring lie where they cross a height, as `polygonContains` tells it. */
function crossingsAt(ring: readonly Point[], y: number): number[] {
  const crossings: number[] = [];
  let [x0, y0] = ring.at(-1)!;
  for (const [x1, y1] of ring) {
    if (y1 > y !== y0 > y) crossings.push(((x0 - x1) * (y - y1)) / (y0 - y1) + x1);
    [x0, y0] = [x1, y1];
  }
  return crossings;
}

// Where the lines run that `insideOf` tries across a ring, as shares of its height. At one alone a ring can be next to
// nothing wide, as where a line runs out of it and back.
const ACROSS = [1 / 2, 1 / 4, 3 / 4];

/** A place well inside `rings` and in none of their holes: the middle of the widest stretch across them, on a few lines between their `top` and `bottom`. */
export function insideOf(rings: Rings, { top, bottom }: Frame): Point {
  let [place, widest]: [Point, number] = [rings[0]![0]!, 0];
  for (const share of ACROSS) {
    const y = top + share * (bottom - top);
    const edges = rings.flatMap((ring) => crossingsAt(ring, y)).sort((a, b) => a - b);
    for (let i = 1; i < edges.length; i += 2) {
      const width = edges[i]! - edges[i - 1]!;
      if (width > widest) [place, widest] = [[edges[i - 1]! + width / 2, y], width];
    }
  }
  return place;
}

/**
 * The numbers that divide the way from one number to another into so many equal steps, those two left out. Worked out in
 * another order they can differ in the last digit, and that decides which of two places as near the centre a label takes.
 */
export const stepsBetween = (from: number, to: number, steps: number): number[] => Array.from({ length: steps - 1 }, (_, i) => from + ((1 + i) * (to - from)) / steps);

/** The places of a grid of so many steps across a box and down it, row by row, none of them on its edge. */
export function gridOver({ left, top, right, bottom }: Frame, steps: number): Point[] {
  const xs = stepsBetween(left, right, steps);
  return stepsBetween(top, bottom, steps).flatMap((y) => xs.map((x): Point => [x, y]));
}

/** `places` from the nearest to `centre` to the farthest, those as far away as each other in the order given. */
export function nearestFirst(places: readonly Point[], centre: Point): Point[] {
  const away = ([x, y]: Point): number => (x - centre[0]) * (x - centre[0]) + (y - centre[1]) * (y - centre[1]);
  return [...places].sort((a, b) => away(a) - away(b));
}

/** Whether `place` is in an area. */
export const isWithin = (rings: Rings, place: Point): boolean => rings.filter((ring) => polygonContains(ring, place)).length % 2 === 1;

/** Whether places at one height are in an area, by how far across they lie: `isWithin` for many, in one pass over its edges. */
export function withinAt(rings: Rings, y: number): (x: number) => boolean {
  const crossings = rings.flatMap((ring) => crossingsAt(ring, y));
  return (x) => {
    let inside = false;
    for (const crossing of crossings) if (x < crossing) inside = !inside;
    return inside;
  };
}

/** The points less those nearer than `least` to the one kept before, always with the first and the last. */
export function thinned(points: readonly Point[], least: number): Point[] {
  const kept: Point[] = [];
  points.forEach((point, i) => {
    const before = kept.at(-1);
    if (before === undefined || i === points.length - 1 || squaredDistance(before, point) >= least * least) kept.push(point);
  });
  return kept;
}

export const squaredDistance = ([x0, y0]: Point, [x1, y1]: Point): number => (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0);
export const distanceBetween = (a: Point, b: Point): number => Math.sqrt(squaredDistance(a, b));

/** From one point towards another, a unit long: nowhere where they are one. */
export function towards(a: Point, b: Point): Point {
  const length = distanceBetween(a, b);
  return length === 0 ? [0, 0] : [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
}
