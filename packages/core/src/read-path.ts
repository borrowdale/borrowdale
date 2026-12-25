import { drawWithin, type Budget } from './budget.js';
import { normalizedPath, pointsOnPath, type Segment } from './engine/path-data.js';
import { extentOf } from './fit-path.js';
import type { Point } from './types.js';

// How near its curve a line can come, as a share of how far from 0 the curve lies: numbers there are no finer.
const FINEST = 4e-15;

/** One outline of path data, from a move to the next, to be measured and then drawn as lines. */
export interface PathOutline {
  /** The ends of its segments and the control points of its curves, in order. */
  corners: Point[];
  /** How far its curves reach. */
  extent: readonly [left: number, right: number, top: number, bottom: number];
  /** Its places in order, no curve more than `within` units from the lines between them. */
  flattened: (within: number) => Point[];
}

/**
 * The outlines of the path data `d`. Reading it is charged to `budget`, and so is every call of `flattened`. Throws as
 * `sketch` does for path data it cannot draw.
 */
export function readPath(d: string, budget: Budget): PathOutline[] {
  const outlines: Segment[][] = [];
  for (const segment of drawWithin(budget, () => normalizedPath(d))) {
    if (segment.key === 'M') outlines.push([segment]);
    else outlines.at(-1)!.push(segment);
  }
  return outlines.map((segments) => {
    const corners = segments.flatMap(({ data }) => Array.from({ length: data.length / 2 }, (_, i): Point => [data[2 * i]!, data[2 * i + 1]!]));
    const finest = FINEST * corners.reduce((most, [x, y]) => Math.max(most, Math.abs(x), Math.abs(y)), 0);
    return {
      corners,
      extent: extentOf(segments),
      flattened: (within) => {
        const distance = Math.max(within, finest);
        // The engine measures how flat a curve is as 16 times the square of a distance, which can be too small to write.
        return drawWithin(budget, () => pointsOnPath(segments, Math.max(16 * distance * distance, Number.MIN_VALUE))[0]!);
      },
    };
  });
}
