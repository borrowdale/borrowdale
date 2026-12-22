// The Delaunay triangulation of a set of points, by a sweep from the centre outward. A port of
// delaunator 5.1.0 (Copyright 2026 Mapbox, ISC; see THIRD_PARTY_NOTICES.md), computed once rather than
// updated in place. It uses + − × ÷ and Math's exact abs, ceil, floor, max and sqrt only, with
// `orient2d` deciding which side of an edge a point lies on exactly, so every JavaScript engine joins
// the same triangles.
import { orient2d } from './orient.js';

/** 2^-52: points closer than this on both axes count as one. */
export const EPSILON = 2.220446049250313e-16;
/** Edges still to check while flipping; delaunator caps the stack, as only degenerate input fills it. */
const EDGE_STACK = new Uint32Array(512);

/**
 * The triangulation of points given as `[x0, y0, x1, y1, …]`. Duplicate points are left out of
 * every triangle. With fewer than three points, or all of them on a line, there are no triangles and
 * the hull lists the points in order along the line.
 */
export class Delaunator {
  readonly coords: Float64Array;
  /** Point indices, three per triangle, each triangle counter-clockwise on screen. */
  readonly triangles: Uint32Array;
  /**
   * For half-edge `i` (from `triangles[i]` to the next vertex of its triangle), its twin in the
   * neighbouring triangle, or -1 on the hull.
   */
  readonly halfedges: Int32Array;
  /**
   * Point indices on the convex hull, counter-clockwise on screen. The three arrays are fixed to the
   * instance but not frozen: they are views of its working buffers, which it no longer uses.
   */
  readonly hull: Uint32Array;

  #triangles: Uint32Array;
  #halfedges: Int32Array;
  #trianglesLength = 0;
  readonly #hashSize: number;
  readonly #hullPrev: Uint32Array;
  readonly #hullNext: Uint32Array;
  readonly #hullTri: Uint32Array;
  readonly #hullHash: Int32Array;
  #hullStart = 0;
  #cx = 0;
  #cy = 0;

  constructor(coords: Float64Array) {
    const n = coords.length >> 1;
    this.coords = coords;
    const maxTriangles = Math.max(2 * n - 5, 0);
    this.#triangles = new Uint32Array(maxTriangles * 3);
    this.#halfedges = new Int32Array(maxTriangles * 3);
    this.#hashSize = Math.ceil(Math.sqrt(n));
    this.#hullPrev = new Uint32Array(n);
    this.#hullNext = new Uint32Array(n);
    this.#hullTri = new Uint32Array(n);
    this.#hullHash = new Int32Array(this.#hashSize);
    ({ triangles: this.triangles, halfedges: this.halfedges, hull: this.hull } = this.#triangulate());
  }

  /** Triangulates the points: the triangles, their half-edges' twins and the hull. */
  #triangulate(): { triangles: Uint32Array; halfedges: Int32Array; hull: Uint32Array } {
    const coords = this.coords;
    const hullPrev = this.#hullPrev;
    const hullNext = this.#hullNext;
    const hullTri = this.#hullTri;
    const hullHash = this.#hullHash;
    const n = coords.length >> 1;
    const ids = new Uint32Array(n);
    const dists = new Float64Array(n);
    const x = (i: number): number => coords[2 * i]!;
    const y = (i: number): number => coords[2 * i + 1]!;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      if (x(i) < minX) minX = x(i);
      if (y(i) < minY) minY = y(i);
      if (x(i) > maxX) maxX = x(i);
      if (y(i) > maxY) maxY = y(i);
      ids[i] = i;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    // The seed triangle: the point nearest the centre, the point nearest that, and the point making
    // the smallest circumcircle with the two.
    let i0 = 0;
    let i1 = 0;
    let i2 = 0;
    for (let i = 0, minDist = Infinity; i < n; i++) {
      const d = dist(cx, cy, x(i), y(i));
      if (d < minDist) {
        i0 = i;
        minDist = d;
      }
    }
    const i0x = x(i0);
    const i0y = y(i0);
    for (let i = 0, minDist = Infinity; i < n; i++) {
      if (i === i0) continue;
      const d = dist(i0x, i0y, x(i), y(i));
      if (d < minDist && d > 0) {
        i1 = i;
        minDist = d;
      }
    }
    let i1x = x(i1);
    let i1y = y(i1);
    let minRadius = Infinity;
    for (let i = 0; i < n; i++) {
      if (i === i0 || i === i1) continue;
      const r = circumradius(i0x, i0y, i1x, i1y, x(i), y(i));
      if (r < minRadius) {
        i2 = i;
        minRadius = r;
      }
    }
    let i2x = x(i2);
    let i2y = y(i2);

    if (minRadius === Infinity) {
      // Every point is on one line: the hull lists them along it, by x, or by y if x never changes.
      for (let i = 0; i < n; i++) dists[i] = x(i) - coords[0]! || y(i) - coords[1]!;
      quicksort(ids, dists, 0, n - 1);
      const hull = new Uint32Array(n);
      let j = 0;
      for (let i = 0, d0 = -Infinity; i < n; i++) {
        const id = ids[i]!;
        const d = dists[id]!;
        if (d > d0) {
          hull[j++] = id;
          d0 = d;
        }
      }
      return { triangles: new Uint32Array(0), halfedges: new Int32Array(0), hull: hull.subarray(0, j) };
    }

    // The seed triangle runs counter-clockwise on screen.
    if (orient2d(i0x, i0y, i1x, i1y, i2x, i2y) < 0) {
      [i1, i2] = [i2, i1];
      [i1x, i2x] = [i2x, i1x];
      [i1y, i2y] = [i2y, i1y];
    }
    const [centerX, centerY] = circumcenter(i0x, i0y, i1x, i1y, i2x, i2y);
    this.#cx = centerX;
    this.#cy = centerY;
    for (let i = 0; i < n; i++) dists[i] = dist(x(i), y(i), centerX, centerY);
    // The other points join the hull nearest the seed's circumcentre first.
    quicksort(ids, dists, 0, n - 1);

    this.#hullStart = i0;
    let hullSize = 3;
    hullNext[i0] = hullPrev[i2] = i1;
    hullNext[i1] = hullPrev[i0] = i2;
    hullNext[i2] = hullPrev[i1] = i0;
    hullTri[i0] = 0;
    hullTri[i1] = 1;
    hullTri[i2] = 2;
    hullHash.fill(-1);
    hullHash[this.#hashKey(i0x, i0y)] = i0;
    hullHash[this.#hashKey(i1x, i1y)] = i1;
    hullHash[this.#hashKey(i2x, i2y)] = i2;
    this.#trianglesLength = 0;
    this.#addTriangle(i0, i1, i2, -1, -1, -1);

    for (let k = 0, xp = 0, yp = 0; k < ids.length; k++) {
      const i = ids[k]!;
      const px = x(i);
      const py = y(i);
      // A point on (or within EPSILON of) the one before is left out.
      if (k > 0 && Math.abs(px - xp) <= EPSILON && Math.abs(py - yp) <= EPSILON) continue;
      xp = px;
      yp = py;
      if (i === i0 || i === i1 || i === i2) continue;

      // An edge of the hull the point sees, found through the hash of edges by angle.
      let start = 0;
      for (let j = 0, key = this.#hashKey(px, py); j < this.#hashSize; j++) {
        start = hullHash[(key + j) % this.#hashSize]!;
        if (start !== -1 && start !== hullNext[start]) break;
      }
      start = hullPrev[start]!;
      let e = start;
      let q = hullNext[e]!;
      while (orient2d(px, py, x(e), y(e), x(q), y(q)) >= 0) {
        e = q;
        if (e === start) {
          e = -1;
          break;
        }
        q = hullNext[e]!;
      }
      // Most likely a point almost on another: it is left out.
      if (e === -1) continue;

      // The first triangle from the point, then flips until every edge is Delaunay.
      let t = this.#addTriangle(e, i, hullNext[e]!, -1, -1, hullTri[e]!);
      hullTri[i] = this.#legalize(t + 2);
      hullTri[e] = t;
      hullSize++;

      // Forward along the hull, adding the triangles the point sees.
      let next = hullNext[e]!;
      q = hullNext[next]!;
      while (orient2d(px, py, x(next), y(next), x(q), y(q)) < 0) {
        t = this.#addTriangle(next, i, q, hullTri[i]!, -1, hullTri[next]!);
        hullTri[i] = this.#legalize(t + 2);
        hullNext[next] = next;
        hullSize--;
        next = q;
        q = hullNext[next]!;
      }
      // And backward, from the other side.
      if (e === start) {
        q = hullPrev[e]!;
        while (orient2d(px, py, x(q), y(q), x(e), y(e)) < 0) {
          t = this.#addTriangle(q, i, e, -1, hullTri[e]!, hullTri[q]!);
          this.#legalize(t + 2);
          hullTri[q] = t;
          hullNext[e] = e;
          hullSize--;
          e = q;
          q = hullPrev[e]!;
        }
      }

      this.#hullStart = hullPrev[i] = e;
      hullNext[e] = hullPrev[next] = i;
      hullNext[i] = next;
      hullHash[this.#hashKey(px, py)] = i;
      hullHash[this.#hashKey(x(e), y(e))] = e;
    }

    const hull = new Uint32Array(hullSize);
    for (let i = 0, e = this.#hullStart; i < hullSize; i++) {
      hull[i] = e;
      e = hullNext[e]!;
    }
    return { triangles: this.#triangles.subarray(0, this.#trianglesLength), halfedges: this.#halfedges.subarray(0, this.#trianglesLength), hull };
  }

  /** A key for an edge's angle around the seed circumcentre, without trigonometry. */
  #hashKey(x: number, y: number): number {
    return Math.floor(pseudoAngle(x - this.#cx, y - this.#cy) * this.#hashSize) % this.#hashSize;
  }

  /**
   * Flips the edge `a` and the triangles it uncovers while a point lies inside the circumcircle of
   * the triangle across; the half-edge of the last triangle checked.
   */
  #legalize(a: number): number {
    const triangles = this.#triangles;
    const halfedges = this.#halfedges;
    const coords = this.coords;
    let i = 0;
    let ar = 0;
    while (true) {
      const b = halfedges[a]!;
      const a0 = a - (a % 3);
      ar = a0 + ((a + 2) % 3);
      // A hull edge: nothing to flip.
      if (b === -1) {
        if (i === 0) break;
        a = EDGE_STACK[--i]!;
        continue;
      }
      const b0 = b - (b % 3);
      const al = a0 + ((a + 1) % 3);
      const bl = b0 + ((b + 2) % 3);
      const p0 = triangles[ar]!;
      const pr = triangles[a]!;
      const pl = triangles[al]!;
      const p1 = triangles[bl]!;
      const illegal = inCircle(
        coords[2 * p0]!, coords[2 * p0 + 1]!,
        coords[2 * pr]!, coords[2 * pr + 1]!,
        coords[2 * pl]!, coords[2 * pl + 1]!,
        coords[2 * p1]!, coords[2 * p1 + 1]!,
      );
      if (illegal) {
        triangles[a] = p1;
        triangles[b] = p0;
        const hbl = halfedges[bl]!;
        // The edge swapped on the far side of the hull (rare): its triangle on the hull changes.
        if (hbl === -1) {
          let e = this.#hullStart;
          do {
            if (this.#hullTri[e] === bl) {
              this.#hullTri[e] = a;
              break;
            }
            e = this.#hullPrev[e]!;
          } while (e !== this.#hullStart);
        }
        this.#link(a, hbl);
        this.#link(b, halfedges[ar]!);
        this.#link(ar, bl);
        const br = b0 + ((b + 1) % 3);
        if (i < EDGE_STACK.length) EDGE_STACK[i++] = br;
      } else {
        if (i === 0) break;
        a = EDGE_STACK[--i]!;
      }
    }
    return ar;
  }

  #link(a: number, b: number): void {
    this.#halfedges[a] = b;
    if (b !== -1) this.#halfedges[b] = a;
  }

  /** Adds the triangle `i0`, `i1`, `i2` next to half-edges `a`, `b` and `c`; its first half-edge. */
  #addTriangle(i0: number, i1: number, i2: number, a: number, b: number, c: number): number {
    const t = this.#trianglesLength;
    this.#triangles[t] = i0;
    this.#triangles[t + 1] = i1;
    this.#triangles[t + 2] = i2;
    this.#link(t, a);
    this.#link(t + 1, b);
    this.#link(t + 2, c);
    this.#trianglesLength += 3;
    return t;
  }
}

/** Grows with the angle of (dx, dy), from 0 to 1, without trigonometry. */
function pseudoAngle(dx: number, dy: number): number {
  const p = dx / (Math.abs(dx) + Math.abs(dy));
  return (dy > 0 ? 3 - p : 1 + p) / 4;
}

/** The squared distance between two points. */
function dist(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Whether `p` lies inside the circle through `a`, `b` and `c`. */
function inCircle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, px: number, py: number): boolean {
  const dx = ax - px;
  const dy = ay - py;
  const ex = bx - px;
  const ey = by - py;
  const fx = cx - px;
  const fy = cy - py;
  const ap = dx * dx + dy * dy;
  const bp = ex * ex + ey * ey;
  const cp = fx * fx + fy * fy;
  return dx * (ey * cp - bp * fy) - dy * (ex * cp - bp * fx) + ap * (ex * fy - ey * fx) < 0;
}

/** The squared radius of the circle through `a`, `b` and `c`. */
function circumradius(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const ex = cx - ax;
  const ey = cy - ay;
  const bl = dx * dx + dy * dy;
  const cl = ex * ex + ey * ey;
  const d = 0.5 / (dx * ey - dy * ex);
  const x = (ey * bl - dy * cl) * d;
  const y = (dx * cl - ex * bl) * d;
  return x * x + y * y;
}

/** The centre of the circle through `a`, `b` and `c`. */
function circumcenter(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const ex = cx - ax;
  const ey = cy - ay;
  const bl = dx * dx + dy * dy;
  const cl = ex * ex + ey * ey;
  const d = 0.5 / (dx * ey - dy * ex);
  return [ax + (ey * bl - dy * cl) * d, ay + (dx * cl - ex * bl) * d];
}

/** Sorts point indices `ids` by their `dists`, from `left` to `right` inclusive. */
function quicksort(ids: Uint32Array, dists: Float64Array, left: number, right: number): void {
  if (right - left <= 20) {
    for (let i = left + 1; i <= right; i++) {
      const temp = ids[i]!;
      const tempDist = dists[temp]!;
      let j = i - 1;
      while (j >= left && dists[ids[j]!]! > tempDist) ids[j + 1] = ids[j--]!;
      ids[j + 1] = temp;
    }
    return;
  }
  const median = (left + right) >> 1;
  let i = left + 1;
  let j = right;
  swap(ids, median, i);
  if (dists[ids[left]!]! > dists[ids[right]!]!) swap(ids, left, right);
  if (dists[ids[i]!]! > dists[ids[right]!]!) swap(ids, i, right);
  if (dists[ids[left]!]! > dists[ids[i]!]!) swap(ids, left, i);
  const temp = ids[i]!;
  const tempDist = dists[temp]!;
  while (true) {
    do i++;
    while (dists[ids[i]!]! < tempDist);
    do j--;
    while (dists[ids[j]!]! > tempDist);
    if (j < i) break;
    swap(ids, i, j);
  }
  ids[left + 1] = ids[j]!;
  ids[j] = temp;
  if (right - i + 1 >= j - left) {
    quicksort(ids, dists, i, right);
    quicksort(ids, dists, left, j - 1);
  } else {
    quicksort(ids, dists, left, j - 1);
    quicksort(ids, dists, i, right);
  }
}

function swap(array: Uint32Array, i: number, j: number): void {
  const temp = array[i]!;
  array[i] = array[j]!;
  array[j] = temp;
}
