// Writing on a region: where its name or its value fits inside it, clear of its borders and of the holes in it.
import {
  boxAt, CENTRED, inkOn, isHex, polygonArea, polygonCentroid, polygonContains, type ChartNode, type Drawing, type Extent, type SeedKey,
} from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import { visiblePart } from './clip-rectangle.js';
import { extentOf } from './projection.js';
import type { Frame } from './shapes.js';

// The room kept between a text and the borders round it.
const CLEAR = 2;
// The steps across and down a region between the places tried where its centre has no room, none of them on its edge.
const STEPS = 24;

/** The rings of an area as drawn, its holes among them. */
export type DrawnArea = readonly (readonly Point[])[];

/**
 * `text` on the largest of `areas`, or nothing where it has no room: at the centre of the area, else at the
 * nearest place of a grid across it. It is white on a dark `flat` colour, and stands on a white plate where the
 * region is hatched, `flat` left undefined, or its colour cannot be told.
 */
export function regionLabel(drawing: Drawing, areas: readonly DrawnArea[], text: string, flat: string | undefined, key: SeedKey): ChartNode[] {
  const { left, right, up, down } = drawing.extent(text, CENTRED);
  const room: Extent = { left: left + CLEAR, right: right + CLEAR, up: up + CLEAR, down: down + CLEAR };
  const spot = spotIn(areas, room);
  if (spot === undefined) return [];
  const [x, y] = spot;
  const label = drawing.textMark(text, { ...CENTRED, x, y });
  if (!isHex(flat)) return [drawing.plate(boxAt(room, x, y), [...key, 'plate']), label];
  return [{ ...label, fill: inkOn(flat) ?? label.fill }];
}

/** Where a text that takes `room` about its middle has it, clear of every ring of the largest of `areas`. */
function spotIn(areas: readonly DrawnArea[], room: Extent): Point | undefined {
  // An area cut in two at the edge of the drawing has an outer ring for each part: the largest ring decides.
  const [area, ring] = areas.flatMap((rings) => rings.map((points) => [rings, points, Math.abs(polygonArea(points))] as const))
    .reduce((a, b) => (b[2] > a[2] ? b : a));
  const { left, right, top, bottom } = extentOf([ring]);
  if (right - left < room.left + room.right || bottom - top < room.up + room.down) return undefined;
  // The centre of mass of a ring that crosses itself can lie outside the ring's box, or nowhere: the middle of the box
  // will do then.
  const [x, y] = polygonCentroid(ring);
  const centre: Point = x >= left && x <= right && y >= top && y <= bottom ? [x, y] : [(left + right) / 2, (top + bottom) / 2];
  const free = (place: Point): boolean =>
    !area.some((points) => reaches(points, boxAt(room, place[0], place[1]))) && area.filter((points) => polygonContains(points, place)).length % 2 === 1;
  if (free(centre)) return centre;
  let nearest: Point | undefined;
  let least = Infinity;
  for (let down = 1; down < STEPS; down++) {
    for (let across = 1; across < STEPS; across++) {
      const place: Point = [left + (across * (right - left)) / STEPS, top + (down * (bottom - top)) / STEPS];
      const away = (place[0] - centre[0]) * (place[0] - centre[0]) + (place[1] - centre[1]) * (place[1] - centre[1]);
      if (away < least && free(place)) [nearest, least] = [place, away];
    }
  }
  return nearest;
}

/** Whether an edge of `ring` reaches into `box`, from outside or wholly within it. */
export function reaches(ring: readonly Point[], box: Frame): boolean {
  return ring.some((end, i) => {
    const start = ring.at(i - 1)!;
    // Most edges lie beyond one side, which is far cheaper to tell than where they come in.
    if (Math.max(start[0], end[0]) < box.left || Math.min(start[0], end[0]) > box.right) return false;
    if (Math.max(start[1], end[1]) < box.top || Math.min(start[1], end[1]) > box.bottom) return false;
    const [from, to] = visiblePart(start, end, box);
    return from < to;
  });
}
