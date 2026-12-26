// Writing on a region: where its name or its value fits inside it, clear of its borders and of the holes in it.
import { boxAt, CENTRED, inkOn, isHex, polygonArea, type ChartNode, type Drawing, type Extent, type SeedKey } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import type { Covered } from './covers.js';
import { clearPlaces } from './places.js';
import { centreOf, extentOf, nearestFirst, stepsBetween, type Rings } from './rings.js';

// The room kept between a text and the borders round it.
const CLEAR = 2;
// The steps across and down a region between the places tried where its centre has no room, none of them on its edge.
const STEPS = 24;

/**
 * `text` on the largest of `areas`, or nothing where it has no room: at the centre of the area, else at the
 * nearest place of a grid across it. It is white on a dark `flat` colour, and stands on a white plate where the
 * region is hatched, `flat` left undefined, or its colour cannot be told. It stands on no place that is `covered` later.
 */
export function regionLabel(drawing: Drawing, areas: readonly Rings[], text: string, flat: string | undefined, key: SeedKey, covered?: Covered): ChartNode[] {
  const { left, right, up, down } = drawing.extent(text, CENTRED);
  const room: Extent = { left: left + CLEAR, right: right + CLEAR, up: up + CLEAR, down: down + CLEAR };
  const spot = spotIn(areas, room, covered);
  if (spot === undefined) return [];
  const [x, y] = spot;
  const label = drawing.textMark(text, { ...CENTRED, x, y });
  if (!isHex(flat)) return [drawing.plate(boxAt(room, x, y), [...key, 'plate']), label];
  return [{ ...label, fill: inkOn(flat) ?? label.fill }];
}

/** Where a text that takes `room` about its middle has it, clear of every ring of the largest of `areas`, on ground not `covered`. */
function spotIn(areas: readonly Rings[], room: Extent, covered?: Covered): Point | undefined {
  // An area cut in two at the edge of the drawing has an outer ring for each part: the largest ring decides.
  const [area, ring] = areas.flatMap((rings) => rings.map((points) => [rings, points, Math.abs(polygonArea(points))] as const))
    .reduce((a, b) => (b[2] > a[2] ? b : a));
  const extent = extentOf([ring]);
  const { left, right, top, bottom } = extent;
  if (right - left < room.left + room.right || bottom - top < room.up + room.down) return undefined;
  const centre = centreOf(ring, extent);
  const isCovered = covered?.(extent);
  /** Of the places where columns cross rows, the nearest to the centre that has room and is not covered. */
  const nearest = (xs: readonly number[], ys: readonly number[]): Point | undefined =>
    nearestFirst(clearPlaces(area, room, xs, ys), centre).find(([x, y]) => !isCovered?.(boxAt(room, x, y)));
  return nearest([centre[0]], [centre[1]]) ?? nearest(stepsBetween(left, right, STEPS), stepsBetween(top, bottom, STEPS));
}
