// Delaunay triangulations and Voronoi diagrams clipped to a rectangle. A port of d3-delaunay 6.0.6
// (Copyright 2018-2026 Observable, Inc., 2021 Mapbox, ISC; see THIRD_PARTY_NOTICES.md): its Delaunay
// and Voronoi classes, returning arrays rather than drawing to a context. Points all on one line are
// this package's own case: d3 moves them off the line by a hundred-millionth of its length, which
// leaves points under a pixel apart with overlapping cells, so here each takes the strip between the
// bisectors with its neighbours along the line, exactly. Only + − × ÷ and Math's exact abs, floor,
// sign, min and max are used, so every JavaScript engine draws the same cells.
import type { Point } from '@borrowdale/core';
import { Delaunator } from './delaunator.js';
import { clipHalfPlane } from './polygon.js';

/** A segment from (x0, y0) to (x1, y1). */
export type Segment = readonly [x0: number, y0: number, x1: number, y1: number];

/** A triangulation is on one line when no triangle's cross product, twice its area, exceeds 1e-10, as d3 judges. */
function collinear(triangles: Uint32Array, coords: Float64Array): boolean {
  for (let i = 0; i < triangles.length; i += 3) {
    const a = 2 * triangles[i]!;
    const b = 2 * triangles[i + 1]!;
    const c = 2 * triangles[i + 2]!;
    const cross = (coords[c]! - coords[a]!) * (coords[b + 1]! - coords[a + 1]!) - (coords[b]! - coords[a]!) * (coords[c + 1]! - coords[a + 1]!);
    if (cross > 1e-10) return false;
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

/**
 * The Delaunay triangulation of points, with what a Voronoi diagram needs to walk it. The points must
 * be distinct, as a chart's Voronoi series checks before: a second copy has no cell off a line, and on
 * one it would share a strip.
 */
export class Delaunay {
  readonly points: Float64Array;
  readonly halfedges: Int32Array;
  readonly hull: Uint32Array;
  readonly triangles: Uint32Array | Int32Array;
  /** For each point, a half-edge arriving at it, a hull edge where it has one; -1 for a duplicate. */
  readonly inedges: Int32Array;
  /** When three or more points lie on one line, as d3 finds them, every point in order along it; undefined otherwise. */
  readonly collinear: readonly number[] | undefined;
  readonly #hullIndex: Int32Array;

  /** The triangulation of `points`, given as `[x0, y0, x1, y1, …]`. */
  constructor(points: Float64Array) {
    const delaunator = new Delaunator(points);
    this.inedges = new Int32Array(points.length / 2);
    this.#hullIndex = new Int32Array(points.length / 2);
    this.points = delaunator.coords;
    const coords = this.points;
    this.collinear = delaunator.hull.length > 2 && collinear(delaunator.triangles, coords) ? alongLine(coords) : undefined;
    let halfedges = delaunator.halfedges;
    const hull = delaunator.hull;
    let triangles: Uint32Array | Int32Array = delaunator.triangles;
    const inedges = this.inedges.fill(-1);
    const hullIndex = this.#hullIndex.fill(-1);
    // A half-edge arriving at each point, giving its first neighbour: on the hull, the outer one.
    for (let e = 0, n = halfedges.length; e < n; ++e) {
      const p = triangles[e % 3 === 2 ? e - 2 : e + 1]!;
      if (halfedges[e] === -1 || inedges[p] === -1) inedges[p] = e;
    }
    for (let i = 0, n = hull.length; i < n; ++i) hullIndex[hull[i]!] = i;
    // One or two distinct points: a triangle of them, so each has a cell.
    if (hull.length <= 2 && hull.length > 0) {
      triangles = new Int32Array(3).fill(-1);
      halfedges = new Int32Array(3).fill(-1);
      triangles[0] = hull[0]!;
      inedges[hull[0]!] = 1;
      if (hull.length === 2) {
        inedges[hull[1]!] = 0;
        triangles[1] = hull[1]!;
        triangles[2] = hull[1]!;
      }
    }
    this.halfedges = halfedges;
    this.hull = hull;
    this.triangles = triangles;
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

  /** The point nearest (x, y) among `i` and its neighbours, as d3's `find` steps. */
  step(i: number, x: number, y: number): number {
    const { inedges, hull, halfedges, triangles, points } = this;
    if (points.length < 2) return -1;
    if (inedges[i] === -1) return (i + 1) % (points.length >> 1);
    let c = i;
    let dc = square(x - points[i * 2]!) + square(y - points[i * 2 + 1]!);
    const e0 = inedges[i]!;
    let e = e0;
    do {
      const t = triangles[e]!;
      const dt = square(x - points[t * 2]!) + square(y - points[t * 2 + 1]!);
      if (dt < dc) {
        dc = dt;
        c = t;
      }
      e = e % 3 === 2 ? e - 2 : e + 1;
      // A bad triangulation: stop here.
      if (triangles[e] !== i) break;
      e = halfedges[e]!;
      if (e === -1) {
        e = hull[(this.#hullIndex[i]! + 1) % hull.length]!;
        if (e !== t && square(x - points[e * 2]!) + square(y - points[e * 2 + 1]!) < dc) return e;
        break;
      }
    } while (e !== e0);
    return c;
  }
}

function square(value: number): number {
  return value * value;
}

/** Where a point lies against the bounds: a bit for each side it is beyond. */
const LEFT = 0b0001;
const RIGHT = 0b0010;
const TOP = 0b0100;
const BOTTOM = 0b1000;

/** The Voronoi diagram of a triangulation's points, its cells clipped to a rectangle. */
export class Voronoi {
  readonly delaunay: Delaunay;
  readonly xmin: number;
  readonly ymin: number;
  readonly xmax: number;
  readonly ymax: number;
  /** The centre of each triangle's circumcircle: the corners of the cells. */
  readonly circumcenters: Float64Array;
  /** For each point on the hull, the directions of the rays its cell runs out along. */
  readonly vectors: Float64Array;

  constructor(delaunay: Delaunay, [xmin, ymin, xmax, ymax]: readonly [number, number, number, number]) {
    this.delaunay = delaunay;
    this.xmin = xmin;
    this.ymin = ymin;
    this.xmax = xmax;
    this.ymax = ymax;
    const { points, hull, triangles } = delaunay;
    const circumcenters = (this.circumcenters = new Float64Array((triangles.length / 3) * 2));
    const vectors = (this.vectors = new Float64Array(points.length * 2));
    // The hull's barycentre, worked out when a degenerate triangle first needs it.
    let bx: number | undefined;
    let by = 0;
    for (let i = 0, j = 0, n = triangles.length; i < n; i += 3, j += 2) {
      const t1 = triangles[i]! * 2;
      const t2 = triangles[i + 1]! * 2;
      const t3 = triangles[i + 2]! * 2;
      const x1 = points[t1]!;
      const y1 = points[t1 + 1]!;
      const x2 = points[t2]!;
      const y2 = points[t2 + 1]!;
      const x3 = points[t3]!;
      const y3 = points[t3 + 1]!;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const ex = x3 - x1;
      const ey = y3 - y1;
      const ab = (dx * ey - dy * ex) * 2;
      let x: number;
      let y: number;
      if (Math.abs(ab) < 1e-9) {
        // A degenerate triangle's circumcentre is far away, square to the half-edge, on the side
        // away from the hull's barycentre.
        if (bx === undefined) {
          bx = 0;
          for (const h of hull) {
            bx += points[h * 2]!;
            by += points[h * 2 + 1]!;
          }
          bx /= hull.length;
          by /= hull.length;
        }
        const a = 1e9 * Math.sign((bx - x1) * ey - (by - y1) * ex);
        x = (x1 + x3) / 2 - a * ey;
        y = (y1 + y3) / 2 + a * ex;
      } else {
        const d = 1 / ab;
        const bl = dx * dx + dy * dy;
        const cl = ex * ex + ey * ey;
        x = x1 + (ey * bl - dy * cl) * d;
        y = y1 + (dx * cl - ex * bl) * d;
      }
      circumcenters[j] = x;
      circumcenters[j + 1] = y;
    }
    // The rays of the cells on the hull, square to its edges.
    let h = hull[hull.length - 1]!;
    let p0: number;
    let p1 = h * 4;
    let x0: number;
    let x1 = points[2 * h]!;
    let y0: number;
    let y1 = points[2 * h + 1]!;
    for (let i = 0; i < hull.length; ++i) {
      h = hull[i]!;
      p0 = p1;
      x0 = x1;
      y0 = y1;
      p1 = h * 4;
      x1 = points[2 * h]!;
      y1 = points[2 * h + 1]!;
      vectors[p0 + 2] = vectors[p1] = y0 - y1;
      vectors[p0 + 3] = vectors[p1 + 1] = x1 - x0;
    }
  }

  /** Every edge between two cells, clipped to the bounds, as d3's `render` draws them. */
  edges(): Segment[] {
    const { delaunay: { halfedges, inedges, hull, collinear }, circumcenters, vectors } = this;
    const segments: Segment[] = [];
    if (collinear) return this.#bisectors(collinear);
    if (hull.length <= 1) return segments;
    for (let i = 0, n = halfedges.length; i < n; ++i) {
      const j = halfedges[i]!;
      if (j < i) continue;
      const ti = Math.floor(i / 3) * 2;
      const tj = Math.floor(j / 3) * 2;
      this.#segment(circumcenters[ti]!, circumcenters[ti + 1]!, circumcenters[tj]!, circumcenters[tj + 1]!, segments);
    }
    let h0: number;
    let h1 = hull[hull.length - 1]!;
    for (let i = 0; i < hull.length; ++i) {
      h0 = h1;
      h1 = hull[i]!;
      const t = Math.floor(inedges[h1]! / 3) * 2;
      const x = circumcenters[t]!;
      const y = circumcenters[t + 1]!;
      const v = h0 * 4;
      const p = this.#project(x, y, vectors[v + 2]!, vectors[v + 3]!);
      if (p) this.#segment(x, y, p[0], p[1], segments);
    }
    return segments;
  }

  /**
   * Point `i`'s cell, clipped to the bounds, without repeated corners; none for a second copy of a
   * point off a line, while on a line a copy would share a strip (the points must be distinct).
   */
  cellPolygon(i: number): Point[] | undefined {
    if (this.delaunay.collinear) return this.#strip(this.delaunay.collinear, i);
    const points = this.#clip(i);
    if (points === null || points.length === 0) return undefined;
    let n = points.length;
    while (points[0] === points[n - 2] && points[1] === points[n - 1] && n > 1) n -= 2;
    const polygon: Point[] = [[points[0]!, points[1]!]];
    for (let j = 2; j < n; j += 2) {
      if (points[j] !== points[j - 2] || points[j + 1] !== points[j - 1]) polygon.push([points[j]!, points[j + 1]!]);
    }
    return polygon;
  }

  /** Whether (x, y) is in point `i`'s cell. */
  contains(i: number, x: number, y: number): boolean {
    return this.delaunay.step(i, x, y) === i;
  }

  /**
   * Point `i`'s cell when the points lie on one line: the box between the perpendicular bisectors
   * with the points before and after it along the line. A second copy of a point would share a strip.
   */
  #strip(along: readonly number[], i: number): Point[] | undefined {
    const points = this.delaunay.points;
    const at = (k: number): Point => [points[2 * along[k]!]!, points[2 * along[k]! + 1]!];
    const k = along.indexOf(i);
    const [x, y] = at(k);
    let cell: Point[] | undefined = [[this.xmax, this.ymin], [this.xmax, this.ymax], [this.xmin, this.ymax], [this.xmin, this.ymin]];
    if (k > 0) {
      // Keep the side of the bisector with the point before it that holds this point.
      const [px, py] = at(k - 1);
      const [dx, dy] = [px - x, py - y];
      cell = clipHalfPlane(cell, [dx, dy], (dx * (px + x)) / 2 + (dy * (py + y)) / 2);
    }
    if (cell && k < along.length - 1) {
      const [nx, ny] = at(k + 1);
      const [dx, dy] = [nx - x, ny - y];
      cell = clipHalfPlane(cell, [dx, dy], (dx * (nx + x)) / 2 + (dy * (ny + y)) / 2);
    }
    return cell;
  }

  /** The bisector between each point and the next along their line, where it crosses the box. */
  #bisectors(along: readonly number[]): Segment[] {
    const points = this.delaunay.points;
    const segments: Segment[] = [];
    for (let k = 1; k < along.length; k++) {
      const [a, b] = [2 * along[k - 1]!, 2 * along[k]!];
      const [mx, my] = [(points[a]! + points[b]!) / 2, (points[a + 1]! + points[b + 1]!) / 2];
      // Along the bisector, square to the line, from the midpoint: Liang–Barsky against each side.
      const [vx, vy] = [points[a + 1]! - points[b + 1]!, points[b]! - points[a]!];
      let [low, high] = [-Infinity, Infinity];
      for (const [v, from, to] of [[vx, this.xmin - mx, this.xmax - mx], [vy, this.ymin - my, this.ymax - my]] as const) {
        if (v === 0) {
          if (from > 0 || to < 0) [low, high] = [1, 0];
          continue;
        }
        const [t0, t1] = v > 0 ? [from / v, to / v] : [to / v, from / v];
        [low, high] = [Math.max(low, t0), Math.min(high, t1)];
      }
      if (low < high) segments.push([mx + low * vx, my + low * vy, mx + high * vx, my + high * vy]);
    }
    return segments;
  }

  #segment(x0: number, y0: number, x1: number, y1: number, segments: Segment[]): void {
    const c0 = this.#regionCode(x0, y0);
    const c1 = this.#regionCode(x1, y1);
    if (c0 === 0 && c1 === 0) {
      segments.push([x0, y0, x1, y1]);
      return;
    }
    const clipped = this.#clipSegment(x0, y0, x1, y1, c0, c1);
    if (clipped) segments.push(clipped);
  }

  /** The corners of point `i`'s cell, before clipping: circumcentres around it. */
  #cell(i: number): number[] | null {
    const { circumcenters, delaunay: { inedges, halfedges, triangles } } = this;
    const e0 = inedges[i]!;
    if (e0 === -1) return null;
    const points: number[] = [];
    let e = e0;
    do {
      const t = Math.floor(e / 3);
      points.push(circumcenters[t * 2]!, circumcenters[t * 2 + 1]!);
      e = e % 3 === 2 ? e - 2 : e + 1;
      if (triangles[e] !== i) break;
      e = halfedges[e]!;
    } while (e !== e0 && e !== -1);
    return points;
  }

  #clip(i: number): number[] | null {
    // A single point's cell is the whole box.
    if (i === 0 && this.delaunay.hull.length === 1) return this.#box();
    const points = this.#cell(i);
    if (points === null) return null;
    const v = i * 4;
    const V = this.vectors;
    return this.#simplify(V[v] || V[v + 1]
      ? this.#clipInfinite(i, points, V[v]!, V[v + 1]!, V[v + 2]!, V[v + 3]!)
      : this.#clipFinite(i, points));
  }

  #box(): number[] {
    return [this.xmax, this.ymin, this.xmax, this.ymax, this.xmin, this.ymax, this.xmin, this.ymin];
  }

  #clipFinite(i: number, points: readonly number[]): number[] | null {
    const n = points.length;
    let P: number[] | null = null;
    let x0: number;
    let y0: number;
    let x1 = points[n - 2]!;
    let y1 = points[n - 1]!;
    let c0: number;
    let c1 = this.#regionCode(x1, y1);
    let e0: number;
    let e1 = 0;
    for (let j = 0; j < n; j += 2) {
      x0 = x1;
      y0 = y1;
      x1 = points[j]!;
      y1 = points[j + 1]!;
      c0 = c1;
      c1 = this.#regionCode(x1, y1);
      if (c0 === 0 && c1 === 0) {
        e0 = e1;
        e1 = 0;
        if (P) P.push(x1, y1);
        else P = [x1, y1];
      } else {
        let sx0: number;
        let sy0: number;
        let sx1: number;
        let sy1: number;
        if (c0 === 0) {
          const S = this.#clipSegment(x0, y0, x1, y1, c0, c1);
          if (S === null) continue;
          [sx0, sy0, sx1, sy1] = S;
        } else {
          const S = this.#clipSegment(x1, y1, x0, y0, c1, c0);
          if (S === null) continue;
          [sx1, sy1, sx0, sy0] = S;
          e0 = e1;
          e1 = this.#edgeCode(sx0, sy0);
          if (e0 && e1) this.#edge(i, e0, e1, P!, P!.length);
          if (P) P.push(sx0, sy0);
          else P = [sx0, sy0];
        }
        e0 = e1;
        e1 = this.#edgeCode(sx1, sy1);
        if (e0 && e1) this.#edge(i, e0, e1, P!, P!.length);
        if (P) P.push(sx1, sy1);
        else P = [sx1, sy1];
      }
    }
    if (P) {
      e0 = e1;
      e1 = this.#edgeCode(P[0]!, P[1]!);
      if (e0 && e1) this.#edge(i, e0, e1, P, P.length);
    } else if (this.contains(i, (this.xmin + this.xmax) / 2, (this.ymin + this.ymax) / 2)) {
      return this.#box();
    }
    return P;
  }

  /** The part of a segment inside the bounds, by Cohen–Sutherland: none when it misses them. */
  #clipSegment(x0: number, y0: number, x1: number, y1: number, c0: number, c1: number): Segment | null {
    // For robustness, a segment is always clipped in the same order.
    const flip = c0 < c1;
    if (flip) [x0, y0, x1, y1, c0, c1] = [x1, y1, x0, y0, c1, c0];
    while (true) {
      if (c0 === 0 && c1 === 0) return flip ? [x1, y1, x0, y0] : [x0, y0, x1, y1];
      if (c0 & c1) return null;
      let x: number;
      let y: number;
      const c = c0 || c1;
      if (c & BOTTOM) {
        x = x0 + ((x1 - x0) * (this.ymax - y0)) / (y1 - y0);
        y = this.ymax;
      } else if (c & TOP) {
        x = x0 + ((x1 - x0) * (this.ymin - y0)) / (y1 - y0);
        y = this.ymin;
      } else if (c & RIGHT) {
        y = y0 + ((y1 - y0) * (this.xmax - x0)) / (x1 - x0);
        x = this.xmax;
      } else {
        y = y0 + ((y1 - y0) * (this.xmin - x0)) / (x1 - x0);
        x = this.xmin;
      }
      if (c0) {
        x0 = x;
        y0 = y;
        c0 = this.#regionCode(x0, y0);
      } else {
        x1 = x;
        y1 = y;
        c1 = this.#regionCode(x1, y1);
      }
    }
  }

  #clipInfinite(i: number, points: readonly number[], vx0: number, vy0: number, vxn: number, vyn: number): number[] | null {
    let P: number[] | null = Array.from(points);
    let p = this.#project(P[0]!, P[1]!, vx0, vy0);
    if (p) P.unshift(p[0], p[1]);
    p = this.#project(P[P.length - 2]!, P[P.length - 1]!, vxn, vyn);
    if (p) P.push(p[0], p[1]);
    P = this.#clipFinite(i, P);
    if (P) {
      for (let j = 0, n = P.length, c0, c1 = this.#edgeCode(P[n - 2]!, P[n - 1]!); j < n; j += 2) {
        c0 = c1;
        c1 = this.#edgeCode(P[j]!, P[j + 1]!);
        if (c0 && c1) {
          j = this.#edge(i, c0, c1, P, j);
          n = P.length;
        }
      }
    } else if (this.contains(i, (this.xmin + this.xmax) / 2, (this.ymin + this.ymax) / 2)) {
      P = [this.xmin, this.ymin, this.xmax, this.ymin, this.xmax, this.ymax, this.xmin, this.ymax];
    }
    return P;
  }

  /** Inserts the box's corners point `i`'s cell wraps around, from edge code `e0` to `e1`, at `j`. */
  #edge(i: number, e0: number, e1: number, P: number[], j: number): number {
    while (e0 !== e1) {
      let x: number;
      let y: number;
      switch (e0) {
        case TOP | LEFT: e0 = TOP; continue;
        case TOP: e0 = TOP | RIGHT; x = this.xmax; y = this.ymin; break;
        case TOP | RIGHT: e0 = RIGHT; continue;
        case RIGHT: e0 = BOTTOM | RIGHT; x = this.xmax; y = this.ymax; break;
        case BOTTOM | RIGHT: e0 = BOTTOM; continue;
        case BOTTOM: e0 = BOTTOM | LEFT; x = this.xmin; y = this.ymax; break;
        case BOTTOM | LEFT: e0 = LEFT; continue;
        default: e0 = TOP | LEFT; x = this.xmin; y = this.ymin; break;
      }
      // Past the end of P, the comparison holds, so the corner is added there.
      if ((P[j] !== x || P[j + 1] !== y) && this.contains(i, x, y)) {
        P.splice(j, 0, x, y);
        j += 2;
      }
    }
    return j;
  }

  /** Where a ray from (x0, y0) along (vx, vy) leaves the bounds: none if it starts outside them. */
  #project(x0: number, y0: number, vx: number, vy: number): [number, number] | null {
    let t = Infinity;
    let c: number;
    let x: number | undefined;
    let y: number | undefined;
    if (vy < 0) {
      if (y0 <= this.ymin) return null;
      if ((c = (this.ymin - y0) / vy) < t) {
        y = this.ymin;
        x = x0 + (t = c) * vx;
      }
    } else if (vy > 0) {
      if (y0 >= this.ymax) return null;
      if ((c = (this.ymax - y0) / vy) < t) {
        y = this.ymax;
        x = x0 + (t = c) * vx;
      }
    }
    if (vx > 0) {
      if (x0 >= this.xmax) return null;
      if ((c = (this.xmax - x0) / vx) < t) {
        x = this.xmax;
        y = y0 + (t = c) * vy;
      }
    } else if (vx < 0) {
      if (x0 <= this.xmin) return null;
      if ((c = (this.xmin - x0) / vx) < t) {
        x = this.xmin;
        y = y0 + (t = c) * vy;
      }
    }
    return [x!, y!];
  }

  /** Which edges of the box a point lies on. */
  #edgeCode(x: number, y: number): number {
    return (x === this.xmin ? LEFT : x === this.xmax ? RIGHT : 0) | (y === this.ymin ? TOP : y === this.ymax ? BOTTOM : 0);
  }

  /** Which sides of the box a point lies beyond. */
  #regionCode(x: number, y: number): number {
    return (x < this.xmin ? LEFT : x > this.xmax ? RIGHT : 0) | (y < this.ymin ? TOP : y > this.ymax ? BOTTOM : 0);
  }

  /** Drops each corner in line with its neighbours along an axis. */
  #simplify(P: number[] | null): number[] | null {
    if (P && P.length > 4) {
      for (let i = 0; i < P.length; i += 2) {
        const j = (i + 2) % P.length;
        const k = (i + 4) % P.length;
        if ((P[i] === P[j] && P[j] === P[k]) || (P[i + 1] === P[j + 1] && P[j + 1] === P[k + 1])) {
          P.splice(j, 2);
          i -= 2;
        }
      }
      if (!P.length) P = null;
    }
    return P;
  }
}
