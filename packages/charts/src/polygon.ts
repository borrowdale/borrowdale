// Polygons as lists of corners. Area, centroid and containment are ported from d3-polygon 3.0.2
// (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md); clipping by a half-plane,
// setting a convex polygon in from its edges and growing one past them are this package's own. All use + − × ÷, sqrt and
// Math's exact abs, min and max only.
import type { Point } from '@borrowdale/core';

/**
 * The signed area: positive when the corners run counter-clockwise on a screen (y down). Measured
 * from the first corner, where d3 measures from the origin, so that a polygon's size and not its
 * distance from the origin sets the precision: summed from the origin, a polygon a millionth of a
 * unit across, 200 units out, cancels to 0.
 */
export function polygonArea(polygon: readonly Point[]): number {
  const [x0, y0] = polygon[0] ?? [0, 0];
  let area = 0;
  let b = polygon[polygon.length - 1]!;
  for (const a of polygon) {
    area += (b[1] - y0) * (a[0] - x0) - (b[0] - x0) * (a[1] - y0);
    b = a;
  }
  return area / 2;
}

/** The centre of mass of the polygon's area, measured from the first corner as the area is. */
export function polygonCentroid(polygon: readonly Point[]): Point {
  const [x0, y0] = polygon[0] ?? [0, 0];
  let x = 0;
  let y = 0;
  let k = 0;
  let [bx, by] = [polygon[polygon.length - 1]![0] - x0, polygon[polygon.length - 1]![1] - y0];
  for (const [px, py] of polygon) {
    const [ax, ay] = [px - x0, py - y0];
    const c = bx * ay - ax * by;
    k += c;
    x += (bx + ax) * c;
    y += (by + ay) * c;
    [bx, by] = [ax, ay];
  }
  k *= 3;
  return [x0 + x / k, y0 + y / k];
}

/** Whether `point` lies inside the polygon, by the even–odd rule. */
export function polygonContains(polygon: readonly Point[], [x, y]: Point): boolean {
  let inside = false;
  let [x0, y0] = polygon[polygon.length - 1]!;
  for (const [x1, y1] of polygon) {
    if (y1 > y !== y0 > y && x < ((x0 - x1) * (y - y1)) / (y0 - y1) + x1) inside = !inside;
    x0 = x1;
    y0 = y1;
  }
  return inside;
}

/** A segment from (x0, y0) to (x1, y1). */
export type Segment = readonly [x0: number, y0: number, x1: number, y1: number];

/**
 * A convex polygon whose edges carry a number each: `sides[k]` belongs to the edge that ends at
 * `corners[k]`.
 */
export interface SidedPolygon {
  readonly corners: readonly Point[];
  readonly sides: readonly number[];
}

/**
 * The part of a convex polygon where `a · p ≤ c`, by Sutherland–Hodgman: none when that part has no
 * area.
 */
export function clipHalfPlane(polygon: readonly Point[], a: Point, c: number): readonly Point[] | undefined {
  return clipSided({ corners: polygon, sides: polygon.map(() => 0) }, a, c, 0)?.corners;
}

/**
 * The part of a convex polygon where `a · p ≤ c`, as `clipHalfPlane` cuts it, each edge keeping its
 * number and the edge along the line taking `side`: the polygon itself when the line misses it.
 */
export function clipSided(polygon: SidedPolygon, [ax, ay]: Point, c: number, side: number): SidedPolygon | undefined {
  const { corners, sides } = polygon;
  if (!corners.some((e) => ax * e[0] + ay * e[1] - c > 0)) return polygon;
  const kept: Point[] = [];
  const keptSides: number[] = [];
  let s = corners[corners.length - 1]!;
  let ds = ax * s[0] + ay * s[1] - c;
  for (let k = 0; k < corners.length; k++) {
    const e = corners[k]!;
    const de = ax * e[0] + ay * e[1] - c;
    // Only a strict change of side crosses the line: a corner on it is kept once, below.
    const crosses = (ds > 0 && de < 0) || (ds < 0 && de > 0);
    if (crosses) {
      const t = ds / (ds - de);
      kept.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]);
      // Leaving the half-plane, the edge into the crossing is part of the old one; entering it, the
      // edge runs along the line from where the polygon left.
      keptSides.push(ds < 0 ? sides[k]! : side);
    }
    if (de <= 0) {
      kept.push(e);
      // A corner reached from outside without a crossing lies on the line, and so does its edge.
      keptSides.push(ds > 0 && !crosses ? side : sides[k]!);
    }
    s = e;
    ds = de;
  }
  return kept.length >= 3 && polygonArea(kept) !== 0 ? { corners: kept, sides: keptSides } : undefined;
}

/** A convex polygon with each edge moved `distance` inwards: none once nothing is left. */
export function insetPolygon(polygon: readonly Point[], distance: number): readonly Point[] | undefined {
  if (distance === 0) return polygon;
  const area = polygonArea(polygon);
  if (area === 0) return undefined;
  // Turned this way, each edge's normal points out of a polygon whose corners run like this one's.
  const out = area > 0 ? -1 : 1;
  let inset: readonly Point[] | undefined = polygon;
  let p = polygon[polygon.length - 1]!;
  for (const q of polygon) {
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length > 0) {
      const [nx, ny] = [(out * dy) / length, (-out * dx) / length];
      inset = clipHalfPlane(inset, [nx, ny], nx * p[0] + ny * p[1] - distance);
      if (inset === undefined) return undefined;
    }
    p = q;
  }
  return inset;
}

/** How far the polygon runs across at height `y`, left to right: none if it does not reach `y`. */
export function spanAt(polygon: readonly Point[], y: number): [number, number] | undefined {
  let left = Infinity;
  let right = -Infinity;
  let p = polygon[polygon.length - 1]!;
  for (const q of polygon) {
    if ((p[1] <= y && y <= q[1]) || (q[1] <= y && y <= p[1])) {
      // A level side counts by its start, as the next side starts where it ends.
      const x = p[1] === q[1] ? p[0] : p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    p = q;
  }
  return left <= right ? [left, right] : undefined;
}

/**
 * How thick the polygon is: twice its area over its perimeter, which is the radius of the circle
 * inscribed in it where there is one, and about the width of a long thin strip.
 */
export function thickness(polygon: readonly Point[]): number {
  let perimeter = 0;
  let p = polygon[polygon.length - 1]!;
  for (const q of polygon) {
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    perimeter += Math.sqrt(dx * dx + dy * dy);
    p = q;
  }
  return perimeter === 0 ? 0 : (2 * Math.abs(polygonArea(polygon))) / perimeter;
}

/**
 * A polygon with every side moved out by `distance`. A corner goes to where its two sides then meet, but no farther than
 * `most`, as the sides of a sharp one meet far away.
 */
export function grownBy(points: readonly Point[], distance: number, most: number): Point[] {
  // Turned this way, the normal of each side points out of a polygon whose corners run like this one's.
  const outward = polygonArea(points) > 0 ? -1 : 1;
  const ways = points.map(([x, y], i): Point => {
    const [nextX, nextY] = points[(i + 1) % points.length]!;
    const length = Math.sqrt((nextX - x) * (nextX - x) + (nextY - y) * (nextY - y)) || 1;
    return [(outward * (nextY - y)) / length, (outward * (x - nextX)) / length];
  });
  return points.map(([x, y], i): Point => {
    const [[x1, y1], [x2, y2]] = [ways.at(i - 1)!, ways[i]!];
    const [dx, dy] = [x1 + x2, y1 + y2];
    // The corner moves along the sum of the ways out of its two sides: nowhere where those cancel out.
    const squared = dx * dx + dy * dy;
    if (squared === 0) return [x, y];
    const share = Math.min((2 * distance) / squared, most / Math.sqrt(squared));
    return [x + share * dx, y + share * dy];
  });
}
