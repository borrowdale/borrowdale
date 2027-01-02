// Cutting shapes on the drawing at the edge of what the map shows: of the globe as it is laid flat, or of the drawing.
import { clipHalfPlane } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import { crossingsBy, cutAt } from './clip.js';
import { distinct } from './projection.js';
import type { Frame } from './shapes.js';

/** A line, `closed` where it runs on from its last point to its first. */
export interface Line {
  points: readonly Point[];
  closed: boolean;
}

/** The edge of what a map shows, to cut at. */
export interface Edge {
  /** Cuts a ring that does not cross itself to what lies inside. Of one that crosses the edge more than once, the parts stay joined along it. */
  ring: (ring: readonly Point[]) => readonly Point[];
  /** Cuts a line to the stretches of it that lie inside, and nothing along the edge. */
  line: (line: Line) => Line[];
  /** Whether it is that of the globe, and not the frame for want of one that can be cut at. */
  ofGlobe: boolean;
}

/** A side of an edge: what lies inside it is where `out · p` is `reach` at most. */
type Side = readonly [out: Point, reach: number];

const beyond = ([[ax, ay], reach]: Side, [x, y]: Point): number => ax * x + ay * y - reach;

/**
 * The edge along `outline`, the rings of the globe's edge in view, or along `frame` where there are none. One that bends
 * inwards, as that of all the globe on a cone, or in two pieces, as where a cone is cut open in the middle of the view,
 * cannot be cut at line by line: there too it is the frame.
 */
export function edgeAlong(outline: readonly (readonly Point[])[], { left, top, right, bottom }: Frame): Edge {
  const box: Point[] = [[left, top], [right, top], [right, bottom], [left, bottom]];
  const globe = outline.length === 1 ? convexSides(outline[0]!) : undefined;
  const sides = globe ?? convexSides(box)!;
  // A curved edge has up to 360 sides, and each corner of a line is asked for twice: as the end of one step, and as the
  // start of the next.
  let last: Point | undefined;
  let seen = false;
  const visible = (point: Point): boolean => {
    if (point !== last) [last, seen] = [point, sides.every((side) => beyond(side, point) <= 0)];
    return seen;
  };
  const crossings = crossingsBy(visible, (a, b) => {
    let [from, to] = [0, 1];
    for (const side of sides) {
      const [start, end] = [beyond(side, a), beyond(side, b)];
      if (start > 0 && end > 0) return [1, 0];
      if (start > 0) from = Math.max(from, start / (start - end));
      else if (end > 0) to = Math.min(to, start / (start - end));
    }
    return [from, to];
  });
  return {
    ring: (ring) => sides.reduce<readonly Point[] | undefined>((kept, [out, reach]) => kept && clipHalfPlane(kept, out, reach), ring) ?? [],
    line: ({ points, closed }) => {
      const { pieces, crossed, joined } = cutAt(closed ? [...points, points[0]!] : points, visible, crossings);
      if (!crossed) return pieces.map(() => ({ points, closed }));
      if (closed && joined) pieces.push([...pieces.pop()!, ...pieces.shift()!.slice(1)]);
      // A corner on the edge is where the line goes out too.
      return pieces.map((piece) => distinct(piece, false)).filter((piece) => piece.length > 1).map((piece) => ({ points: piece, closed: false }));
    },
    ofGlobe: globe !== undefined,
  };
}

// How far a corner may turn the wrong way for an edge to count as bending outwards: the places on a curve are rounded.
const STRAIGHT = 1e-6;

/** The sides of a ring that bends outwards all the way; nothing for another. */
function convexSides(ring: readonly Point[]): Side[] | undefined {
  const sides = ring.map((b, i): Side => {
    const a = ring.at(i - 1)!;
    const out: Point = [b[1] - a[1], a[0] - b[0]];
    return [out, out[0] * a[0] + out[1] * a[1]];
  });
  const turns = sides.map((side, i) => beyond(side, ring[(i + 1) % ring.length]!));
  if (turns.every((turn) => turn <= STRAIGHT)) return sides;
  if (turns.every((turn) => turn >= -STRAIGHT)) return sides.map(([[x, y], reach]) => [[-x, -y], -reach]);
  return undefined;
}
