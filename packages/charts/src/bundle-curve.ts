// The curve of hierarchical edge bundling: a port of d3-shape 3.2.1's `curveBundle` and the
// `curveBasis` it draws through (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md),
// from its dist/d3-shape.js. They use + − × ÷ only, so they give the same numbers in every engine.
import type { Point } from '@borrowdale/core';
import type { Command } from './curves.js';

/**
 * d3's default straightness: 1 follows the points' basis spline, 0 the straight line between the
 * ends.
 */
export const BUNDLE_BETA = 0.85;

/**
 * The path d3's `curveBundle.beta(beta)` draws through `points`, at least two: where it starts, and the
 * lines and cubic Béziers after it. Each point is first drawn towards the straight line between the
 * ends, by 1 − beta of the way, then the basis spline is drawn through them.
 */
export function bundleCurve(points: readonly Point[], beta: number): { start: Point; commands: Command[] } {
  const j = points.length - 1;
  const [x0, y0] = points[0]!;
  const [dx, dy] = [points[j]![0] - x0, points[j]![1] - y0];
  const straightened = points.map(([x, y], i): Point => {
    const t = i / j;
    return [beta * x + (1 - beta) * (x0 + t * dx), beta * y + (1 - beta) * (y0 + t * dy)];
  });
  return { start: straightened[0]!, commands: basis(straightened) };
}

/**
 * d3's `curveBasis` through `points` after the first: a line to the second for two points; otherwise a
 * line a sixth of the way to the second, a cubic for each point from the third, one more to the last,
 * and a line to it.
 */
function basis(points: readonly Point[]): Command[] {
  const last = points.at(-1)!;
  if (points.length === 2) return [{ to: last }];
  const [a, b] = [points[0]!, points[1]!];
  const cubics = points.slice(2).map((point, i) => cubic(points[i]!, points[i + 1]!, point));
  return [{ to: [(5 * a[0] + b[0]) / 6, (5 * a[1] + b[1]) / 6] }, ...cubics, cubic(points.at(-2)!, last, last), { to: last }];
}

/** The cubic d3's basis draws for the point `next`, after `before` and `at`. */
function cubic(before: Point, at: Point, next: Point): Command {
  return {
    controls: [
      [(2 * before[0] + at[0]) / 3, (2 * before[1] + at[1]) / 3],
      [(before[0] + 2 * at[0]) / 3, (before[1] + 2 * at[1]) / 3],
    ],
    to: [(before[0] + 4 * at[0] + next[0]) / 6, (before[1] + 4 * at[1] + next[1]) / 6],
  };
}
