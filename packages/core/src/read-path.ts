import { drawWithin, type Budget } from './budget.js';
import { normalizedPath, pointsOnPath, type Segment } from './engine/path-data.js';
import { extentOf } from './fit-path.js';
import type { Point } from './types.js';

// How near its curve a line can come, as a share of how far from 0 the curve lies: numbers there are no finer.
const FINEST = 4e-15;

/** A cubic Bézier curve: where it starts, its two control points, and where it ends. */
export type Curve = readonly [Point, Point, Point, Point];

/** One outline of path data, from a move to the next, to be measured and then drawn as lines. */
export interface PathOutline {
  /** The ends of its segments and the control points of its curves, in order. */
  corners: () => Point[];
  /** How far its curves reach. */
  extent: readonly [left: number, right: number, top: number, bottom: number];
  /** Its curves in order, and its lines as curves whose control points are their ends. */
  curves: () => Curve[];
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
    // Made when asked for: a path can have 200,000 outlines, and few callers need all there is to know of each.
    const corners = () => segments.flatMap(({ data }) => Array.from({ length: data.length / 2 }, (_, i): Point => [data[2 * i]!, data[2 * i + 1]!]));
    return {
      corners,
      extent: extentOf(segments),
      curves: () => curvesOf(segments),
      flattened: (within) => {
        const finest = FINEST * corners().reduce((most, [x, y]) => Math.max(most, Math.abs(x), Math.abs(y)), 0);
        const distance = Math.max(within, finest);
        // The engine measures how flat a curve is as 16 times the square of a distance, which can be too small to write.
        return drawWithin(budget, () => pointsOnPath(segments, Math.max(16 * distance * distance, Number.MIN_VALUE))[0]!);
      },
    };
  });
}

function curvesOf(segments: readonly Segment[]): Curve[] {
  const [move, ...drawn] = segments;
  const start: Point = [move!.data[0]!, move!.data[1]!];
  let from = start;
  return drawn.map(({ key, data }): Curve => {
    const to: Point = key === 'Z' ? start : [data.at(-2)!, data.at(-1)!];
    const curve: Curve = key === 'C' ? [from, [data[0]!, data[1]!], [data[2]!, data[3]!], to] : [from, from, to, to];
    from = to;
    return curve;
  });
}
