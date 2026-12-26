// Where a text has room on an area: at the places inside it where no edge reaches into the box the text takes.
import { boxAt, type Extent } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import { reachesInto } from './clip-rectangle.js';
import { withinAt, type Rings } from './rings.js';
import type { Frame } from './shapes.js';

// How much farther than its part in a row an edge is taken to run, in units: far more than rounding moves that part, on a
// drawing of at most 10,000 units. A larger one would only have more boxes looked at, as `reachesInto` decides.
const MARGIN = 1e-6;

/** How far across a place lies, and the box a text takes about it. */
interface Place {
  x: number;
  box: Frame;
}

/**
 * The places at one height whose box no edge has reached into so far, from left to right. All the boxes have the same top
 * and bottom.
 */
interface Row {
  y: number;
  top: number;
  bottom: number;
  places: Place[];
}

/**
 * The places inside `area` where the columns `xs`, from left to right, cross the rows `ys`, from the top down, and a text
 * that takes `room` about each is clear of every edge: row by row. An area can have 100,000 edges, so it goes over them
 * once for all the boxes, and once more for each row with a place left, not for each place.
 */
export function clearPlaces(area: Rings, room: Extent, xs: readonly number[], ys: readonly number[]): Point[] {
  const rows = ys.map((y): Row => ({ y, top: y - room.up, bottom: y + room.down, places: xs.map((x): Place => ({ x, box: boxAt(room, x, y) })) }));
  for (const ring of area) {
    let start = ring.at(-1)!;
    for (const end of ring) {
      for (const row of rows) if (row.places.length > 0) dropReached(row, start, end);
      start = end;
    }
  }
  return rows.filter(({ places }) => places.length > 0).flatMap(({ y, places }) => {
    const isInside = withinAt(area, y);
    return places.filter(({ x }) => isInside(x)).map(({ x }): Point => [x, y]);
  });
}

/** Takes out of a row the places whose box an edge reaches into. */
function dropReached({ top, bottom, places }: Row, start: Point, end: Point): void {
  const [x0, y0] = start;
  const [x1, y1] = end;
  const [upper, lower] = y0 < y1 ? [y0, y1] : [y1, y0];
  if (lower < top || upper > bottom) return;
  // A long edge at a slant passes most boxes by: only those near its part in this row are looked at.
  const [a, b] = y0 === y1 ? [x0, x1] : [acrossAt(start, end, Math.max(upper, top)), acrossAt(start, end, Math.min(lower, bottom))];
  const [left, right] = [Math.min(a, b) - MARGIN, Math.max(a, b) + MARGIN];
  // From the right, so that taking one out moves none of those still to come.
  for (let i = places.length - 1; i >= 0 && places[i]!.box.right >= left; i--) {
    if (places[i]!.box.left <= right && reachesInto(start, end, places[i]!.box)) places.splice(i, 1);
  }
}

/** How far across an edge that is not level lies at a height between its ends. */
const acrossAt = ([x0, y0]: Point, [x1, y1]: Point, y: number): number => x0 + ((y - y0) / (y1 - y0)) * (x1 - x0);
