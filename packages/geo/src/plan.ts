// A plan on the drawing: flat as it is, so that it only has to be moved and scaled.
import type { Point } from '@borrowdale/core';
import { extentOf, placementOf, type Projected } from './projection.js';
import type { Frame, LonLat, Region } from './shapes.js';

/** `regions` scaled to fill `room`, in proportion and centred. All of them lie inside it, so nothing is cut away. */
export function placePlan(regions: readonly Region[], room: Frame): Projected {
  const { scale, x, y } = placementOf(extentOf(regions.flatMap(({ areas }) => areas.flat())), room);
  const at = ([across, down]: LonLat): Point => [x + scale * across, y + scale * down];
  return {
    area: (area) => area.map((ring) => ring.map(at)),
    path: (path) => [path.map(at)],
    outline: () => [],
    at,
  };
}
