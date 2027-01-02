// Lines of points measured along their length.
import type { Point } from '@borrowdale/core';

/** A line of points, such as a timeline's track or a contour line, and how far along it each one is. */
export interface Track {
  points: readonly Point[];
  /** The distance from the start to each point. */
  lengths: readonly number[];
  length: number;
}

export function measured(points: Point[]): Track {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [[x1, y1], [x2, y2]] = [points[i - 1]!, points[i]!];
    lengths.push(lengths[i - 1]! + Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)));
  }
  return { points, lengths, length: lengths.at(-1)! };
}

/** The point `distance` along the track, and the unit normal on its left there. */
export function pointAt(track: Track, distance: number): { point: Point; normal: Point } {
  const { points, lengths } = track;
  // The segment the distance falls in, by halving.
  let [low, high] = [0, points.length - 1];
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (lengths[middle]! <= distance) low = middle;
    else high = middle;
  }
  const [[x1, y1], [x2, y2]] = [points[low]!, points[high]!];
  const span = lengths[high]! - lengths[low]!;
  const t = span === 0 ? 0 : Math.min(1, Math.max(0, (distance - lengths[low]!) / span));
  const [dx, dy] = [x2 - x1, y2 - y1];
  const size = Math.sqrt(dx * dx + dy * dy) || 1;
  return { point: [x1 + dx * t, y1 + dy * t], normal: [dy / size, -dx / size] };
}

/** The unit vector from `a` toward `b`, which are two different points. */
export function unit(a: Point, b: Point): Point {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.sqrt(dx * dx + dy * dy);
  return [dx / length, dy / length];
}
