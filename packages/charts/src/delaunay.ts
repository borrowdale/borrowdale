// Delaunay triangulations, for a Voronoi series' triangles and hull, for a surface's, and to fill in a field
// between its samples. The edge walk and the hull are ported from d3-delaunay 6.0.6 (Copyright 2018-2026 Observable,
// Inc., 2021 Mapbox, ISC; see THIRD_PARTY_NOTICES.md), returning arrays rather than drawing to a context.
// Points all on one line are this package's own case: d3 moves them off the line by a hundred-millionth
// of its length, and here they are joined in order along it instead, their hull its two ends. Only
// + − × ÷ and Math's exact min, max and sqrt are used, so every JavaScript engine draws the same edges.
import type { Point } from '@borrowdale/core';
import { Delaunator, EPSILON } from './delaunator.js';
import type { Segment } from './polygon.js';
import { fail } from './read.js';

/**
 * A triangulation is on one line when every triangle is flat: each third corner lies off the line
 * through the other two by at most a ten-billionth of its distance from the first. d3 compares twice
 * the area itself with 1e-10, which takes a small triangle for a flat one.
 */
function collinear(triangles: Uint32Array, coords: Float64Array): boolean {
  for (let i = 0; i < triangles.length; i += 3) {
    const a = 2 * triangles[i]!;
    const b = 2 * triangles[i + 1]!;
    const c = 2 * triangles[i + 2]!;
    const [bx, by, cx, cy] = [coords[b]! - coords[a]!, coords[b + 1]! - coords[a + 1]!, coords[c]! - coords[a]!, coords[c + 1]! - coords[a + 1]!];
    if (cx * by - bx * cy > 1e-10 * Math.sqrt((bx * bx + by * by) * (cx * cx + cy * cy))) return false;
  }
  return true;
}

/**
 * The points in order along the line they lie on: by the axis they spread further along, then the
 * other. d3 orders by x first, which puts points on a nearly vertical line out of order wherever
 * rounding moves one a hair across.
 */
function alongLine(coords: Float64Array): number[] {
  const spread = (axis: number) => {
    let [low, high] = [Infinity, -Infinity];
    for (let i = axis; i < coords.length; i += 2) [low, high] = [Math.min(low, coords[i]!), Math.max(high, coords[i]!)];
    return high - low;
  };
  const [major, minor] = spread(0) >= spread(1) ? [0, 1] : [1, 0];
  return Array.from({ length: coords.length / 2 }, (_, i) => i)
    .sort((i, j) => coords[2 * i + major]! - coords[2 * j + major]! || coords[2 * i + minor]! - coords[2 * j + minor]! || i - j);
}

/** The Delaunay triangulation of points, which must be distinct, as a chart's Voronoi series and fields check. */
export class Delaunay {
  readonly points: Float64Array;
  readonly halfedges: Int32Array;
  readonly hull: Uint32Array;
  readonly triangles: Uint32Array;
  /** When three or more points lie on one line, every point in order along it; undefined otherwise. */
  readonly collinear: readonly number[] | undefined;

  /** The triangulation of `points`, given as `[x0, y0, x1, y1, …]`. */
  constructor(points: Float64Array) {
    const { coords, halfedges, hull, triangles } = new Delaunator(points);
    this.points = coords;
    this.halfedges = halfedges;
    this.hull = hull;
    this.triangles = triangles;
    this.collinear = hull.length > 2 && collinear(triangles, coords) ? alongLine(coords) : undefined;
  }

  /** Each edge between two triangles, once; the hull's edges are its polygon. On a line, each point joined to the next. */
  innerEdges(): Segment[] {
    const { points, halfedges, triangles, collinear } = this;
    const edges: Segment[] = [];
    if (collinear) {
      for (let k = 1; k < collinear.length; k++) {
        const [a, b] = [2 * collinear[k - 1]!, 2 * collinear[k]!];
        edges.push([points[a]!, points[a + 1]!, points[b]!, points[b + 1]!]);
      }
      return edges;
    }
    for (let i = 0, n = halfedges.length; i < n; ++i) {
      const j = halfedges[i]!;
      if (j < i) continue;
      const ti = triangles[i]! * 2;
      const tj = triangles[j]! * 2;
      edges.push([points[ti]!, points[ti + 1]!, points[tj]!, points[tj + 1]!]);
    }
    return edges;
  }

  /** The convex hull, counter-clockwise on screen: a point for one point, the ends of the line for points on one. */
  hullPolygon(): Point[] {
    const ends = this.collinear && [this.collinear[0]!, this.collinear[this.collinear.length - 1]!];
    return Array.from(ends ?? this.hull, (h) => [this.points[2 * h]!, this.points[2 * h + 1]!] as const);
  }
}

/** The triangles that join the samples of a field, which are `apart`. Fails for samples all on one line. */
export function joined(points: readonly Point[], path: string): Delaunay {
  const delaunay = new Delaunay(new Float64Array(points.flat()));
  if (delaunay.triangles.length === 0 || delaunay.collinear) fail(path, 'needs at least 3 samples that are not all on one line, to join them in triangles');
  return delaunay;
}

/**
 * Fails at a point of the list at `path` drawn at the same spot as another, which the triangulation
 * leaves out; `needs` ends the message, saying what needs its points apart. The same spot is within
 * 2^-52 on both axes, delaunator's tolerance. Drawn positions lie at least 8 units in, where doubles
 * that close are equal, so such points are equal and sort next to each other.
 */
export function apart(points: readonly Point[], path: string, needs: string): void {
  const order = points.map((_, i) => i).sort((i, j) => points[i]![0] - points[j]![0] || points[i]![1] - points[j]![1] || i - j);
  order.slice(1).forEach((i, k) => {
    const j = order[k]!;
    const [[ax, ay], [bx, by]] = [points[i]!, points[j]!];
    if (Math.abs(ax - bx) <= EPSILON && Math.abs(ay - by) <= EPSILON) {
      fail(`${path}[${Math.max(i, j)}]`, `is drawn at the same spot as data[${Math.min(i, j)}]: ${needs}`);
    }
  });
}
