// A plan on the drawing: flat as it is, so that it only has to be moved and scaled.
import type { Point } from '@borrowdale/core';
import { placementOf, type Projected } from './projection.js';
import { extentOf, type Rings } from './rings.js';
import type { Area, Frame, LonLat, Region } from './shapes.js';

/** `regions` scaled to fill `room`, in proportion and centred. All of them lie inside it, so nothing is cut away. */
export function placePlan(regions: readonly Region[], room: Frame): Projected {
  const { scale, x, y } = placementOf(extentOf(regions.flatMap(({ areas }) => areas.flat())), room);
  const at = ([across, down]: LonLat): Point => [x + scale * across, y + scale * down];
  const whole = (area: Area): Rings => area.map((ring) => ring.map(at));
  return {
    area: whole,
    whole,
    cut: (rings) => rings,
    path: (path) => [path.map(at)],
    outline: () => [],
    at,
  };
}
