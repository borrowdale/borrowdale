// Polygons as lists of corners. Area, centroid and containment are ported from d3-polygon 3.0.2
// (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md); clipping by a half-plane and
// setting a convex polygon in from its edges are this package's own. All use + − × ÷, sqrt and
// Math's exact abs, min and max only.
import type { Point } from '@borrowdale/core';

/** The signed area: positive when the corners run counter-clockwise on a screen (y down). */
export function polygonArea(polygon: readonly Point[]): number {
  let area = 0;
  let b = polygon[polygon.length - 1]!;
  for (const a of polygon) {
    area += b[1] * a[0] - b[0] * a[1];
    b = a;
  }
  return area / 2;
}

/** The centre of mass of the polygon's area. */
export function polygonCentroid(polygon: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  let k = 0;
  let b = polygon[polygon.length - 1]!;
  for (const a of polygon) {
    const c = b[0] * a[1] - a[0] * b[1];
    k += c;
    x += (b[0] + a[0]) * c;
    y += (b[1] + a[1]) * c;
    b = a;
  }
  k *= 3;
  return [x / k, y / k];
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

/**
 * The part of a convex polygon where `a · p ≤ c`, by Sutherland–Hodgman: none when that part has no
 * area.
 */
export function clipHalfPlane(polygon: readonly Point[], [ax, ay]: Point, c: number): Point[] | undefined {
  const kept: Point[] = [];
  let s = polygon[polygon.length - 1]!;
  let ds = ax * s[0] + ay * s[1] - c;
  for (const e of polygon) {
    const de = ax * e[0] + ay * e[1] - c;
    // Only a strict change of side crosses the line: a corner on it is kept once, below.
    if ((ds > 0 && de < 0) || (ds < 0 && de > 0)) {
      const t = ds / (ds - de);
      kept.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]);
    }
    if (de <= 0) kept.push(e);
    s = e;
    ds = de;
  }
  return kept.length >= 3 && polygonArea(kept) !== 0 ? kept : undefined;
}

/** A convex polygon with each edge moved `distance` inwards: none once nothing is left. */
export function insetPolygon(polygon: readonly Point[], distance: number): Point[] | undefined {
  if (distance === 0) return [...polygon];
  const area = polygonArea(polygon);
  if (area === 0) return undefined;
  // Turned this way, each edge's normal points out of a polygon whose corners run like this one's.
  const out = area > 0 ? -1 : 1;
  let inset: Point[] | undefined = [...polygon];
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
      const x = p[1] === q[1] ? [p[0], q[0]] : [p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])];
      left = Math.min(left, ...x);
      right = Math.max(right, ...x);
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
