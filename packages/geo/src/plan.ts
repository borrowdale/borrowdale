// A plan on the drawing: flat as it is, so that it only has to be moved and scaled.
import type { Point } from '@borrowdale/core';
import type { Added } from './added.js';
import { clipRectangle } from './clip-rectangle.js';
import { cutTo, placementOf, widened, withLength, type Projected } from './projection.js';
import { extentOf, type Rings } from './rings.js';
import type { Area, Frame, LonLat, Region } from './shapes.js';
import { legOnPlan, wayThrough } from './ways.js';

/**
 * `regions` scaled to fill `room`, in proportion and centred. All of them lie inside it, so nothing of them is cut away.
 * `added` counts the points added along lines.
 */
export function placePlan(regions: readonly Region[], frame: Frame, room: Frame, added: Added): Projected {
  const extent = extentOf(regions.flatMap(({ areas }) => areas.flat()));
  const { scale, x, y } = placementOf(extent, room);
  const at = ([across, down]: LonLat): Point => [x + scale * across, y + scale * down];
  const whole = (area: Area): Rings => area.map((ring) => ring.map(at));
  return {
    area: whole,
    whole,
    cut: (rings) => rings,
    path: (path) => [path.map(at)],
    // Places can lie beside the plan, and off the drawing.
    way(places, bend, width, beyond) {
      const points = wayThrough(places.map(at), (from, to) => legOnPlan(from, to, bend, width, (count) => added.take(count)));
      return withLength(cutTo(clipRectangle(widened(frame, beyond)), { points, starts: true, ends: true }));
    },
    within: (way, beyond) => withLength(way.flatMap((stretch) => cutTo(clipRectangle(widened(frame, beyond)), stretch))),
    outline: () => [],
    ground: () => extentOf([[at([extent.left, extent.top]), at([extent.right, extent.bottom])]]),
    at(place) {
      const [left, top] = at(place);
      return left >= frame.left && left <= frame.right && top >= frame.top && top <= frame.bottom ? [left, top] : undefined;
    },
  };
}
