// A plan on the drawing: flat as it is, so that it only has to be moved and scaled.
import type { Point } from '@borrowdale/core';
import { placementOf, type Projected } from './projection.js';
import { extentOf, type Rings } from './rings.js';
import type { Area, Frame, LonLat, Region } from './shapes.js';

/** `regions` scaled to fill `room`, in proportion and centred. All of them lie inside it, so nothing of them is cut away. */
export function placePlan(regions: readonly Region[], frame: Frame, room: Frame): Projected {
  const extent = extentOf(regions.flatMap(({ areas }) => areas.flat()));
  const { scale, x, y } = placementOf(extent, room);
  const at = ([across, down]: LonLat): Point => [x + scale * across, y + scale * down];
  const whole = (area: Area): Rings => area.map((ring) => ring.map(at));
  return {
    area: whole,
    whole,
    cut: (rings) => rings,
    path: (path) => [path.map(at)],
    outline: () => [],
    ground: () => extentOf([[at([extent.left, extent.top]), at([extent.right, extent.bottom])]]),
    at(place) {
      const [left, top] = at(place);
      return left >= frame.left && left <= frame.right && top >= frame.top && top <= frame.bottom ? [left, top] : undefined;
    },
  };
}
