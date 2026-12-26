// Clipping by a rectangle on the drawing. Ported from d3-geo 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC;
// see THIRD_PARTY_NOTICES.md), returning lists rather than drawing to a stream. A line that only touches the
// rectangle from outside does not cross it here: d3 takes it to, and then loses an area that covers all of
// the rectangle. Coordinates are finite, so d3's limits on them are left out.
import { cutAt, type Clip, type Vertex } from './clip.js';
import { EPSILON } from './math.js';
import type { Frame } from './shapes.js';

// The corners of the rectangle, clockwise on the drawing.
const [TOP_LEFT, TOP_RIGHT, BOTTOM_RIGHT, BOTTOM_LEFT] = [0, 1, 2, 3];

/**
 * How far along the line from `a` to `b`, from 0 to 1, it comes into a rectangle and goes out of it: nowhere unless
 * `from` < `to`.
 */
function visiblePart(a: Vertex, b: Vertex, { left, top, right, bottom }: Frame): [from: number, to: number] {
  let [from, to] = [0, 1];
  for (const [start, end, low, high] of [[a[0], b[0], left, right], [a[1], b[1], top, bottom]] as const) {
    if (start === end) {
      if (start < low || start > high) return [1, 0];
      continue;
    }
    const [atLow, atHigh] = [(low - start) / (end - start), (high - start) / (end - start)];
    from = Math.max(from, Math.min(atLow, atHigh));
    to = Math.min(to, Math.max(atLow, atHigh));
  }
  return [from, to];
}

/**
 * Whether any of an edge lies in a rectangle or along a side of it. One that only touches it, at a corner or with an end,
 * does not reach into it.
 */
export function reachesInto(a: Vertex, b: Vertex, frame: Frame): boolean {
  const [from, to] = visiblePart(a, b, frame);
  return from < to;
}

/** Clips by a rectangle, whose own edges can be seen. */
export function clipRectangle(frame: Frame): Clip {
  const { left, top, right, bottom } = frame;
  const corners: readonly Vertex[] = [[left, top], [right, top], [right, bottom], [left, bottom]];

  const visible = ([x, y]: Vertex): boolean => left <= x && x <= right && top <= y && y <= bottom;

  /** Where the edge from one corner to the next goes out of the rectangle or comes in. */
  function edgeCrossings(a: Vertex, b: Vertex): Vertex[] {
    const [seen, sees] = [visible(a), visible(b)];
    if (seen && sees) return [];
    const [from, to] = visiblePart(a, b, frame);
    const at = (t: number): Vertex => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    if (seen) return [at(to)];
    if (sees) return [at(from)];
    return from < to ? [at(from), at(to)] : [];
  }

  /**
   * The place where the clip edge starts, by how often the polygon winds round it. That is as near to the bottom
   * left corner as `nextCorner` takes a crossing for one at the corner, the first along the edge: at the corner
   * itself, rounding could say of an edge that runs through it that it has yet to come, and has been passed.
   */
  function startInside(polygon: readonly (readonly Vertex[])[]): boolean {
    const start = left + EPSILON;
    let winding = 0;
    for (const ring of polygon) {
      let [ax, ay] = ring[ring.length - 1]!;
      for (const [bx, by] of ring) {
        const side = (bx - ax) * (bottom - ay) - (by - ay) * (start - ax);
        if (ay <= bottom && by > bottom && side > 0) winding++;
        if (ay > bottom && by <= bottom && side < 0) winding--;
        [ax, ay] = [bx, by];
      }
    }
    return winding !== 0;
  }

  /** The next corner clockwise from a place on the rectangle. */
  function nextCorner([x, y]: Vertex): number {
    if (Math.abs(x - left) < EPSILON) return TOP_LEFT;
    if (Math.abs(x - right) < EPSILON) return BOTTOM_RIGHT;
    if (Math.abs(y - top) < EPSILON) return TOP_RIGHT;
    return BOTTOM_LEFT;
  }

  function order(a: Vertex, b: Vertex): number {
    const corner = nextCorner(a);
    const other = nextCorner(b);
    if (corner !== other) return corner - other;
    if (corner === TOP_LEFT) return b[1] - a[1];
    if (corner === TOP_RIGHT) return a[0] - b[0];
    if (corner === BOTTOM_RIGHT) return a[1] - b[1];
    return b[0] - a[0];
  }

  function along(from: Vertex, to: Vertex, pastStart: boolean): Vertex[] {
    let corner = nextCorner(from);
    const last = nextCorner(to);
    if (corner === last && !pastStart) return [];
    const passed: Vertex[] = [];
    do {
      passed.push(corners[corner]!);
      corner = (corner + 1) % 4;
    } while (corner !== last);
    return passed;
  }

  return { visible, cut: (line) => cutAt(line, visible, edgeCrossings), startInside, order, along, outline: () => corners };
}
