// Clipping polygons, by the antimeridian, a circle on the globe or a rectangle on the drawing. Ported from
// d3-geo 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md), whose clip and
// clipRectangle do the same steps apart: here they are one, and work on lists rather than streams.
import { rejoin } from './rejoin.js';

/** A corner of a line or a ring being clipped: a longitude and a latitude in radians, or an x and a y. */
export type Vertex = readonly [x: number, y: number];

/** A line cut to the pieces of it that can be seen, in order. */
export interface Cut {
  pieces: Vertex[][];
  /** Whether it was cut anywhere: one that was not is a single piece, or none when all of it is hidden. */
  crossed: boolean;
  /** Whether both of its ends can be seen, so that the last piece of a ring runs on into the first. */
  joined: boolean;
}

/** What a map is clipped by. A line runs from corner to corner, and a ring repeats none. */
export interface Clip {
  /** Whether a corner can be seen. */
  visible(vertex: Vertex): boolean;
  cut(line: readonly Vertex[]): Cut;
  /** Whether a polygon holds the place the clip edge starts from. */
  startInside(polygon: readonly (readonly Vertex[])[]): boolean;
  /** Compares two crossings by where they lie along the clip edge from its start. */
  order(a: Vertex, b: Vertex): number;
  /**
   * The corners of the clip edge on the way from one crossing to the next: past the place the edge starts
   * from, or not.
   */
  along(from: Vertex, to: Vertex, pastStart: boolean): Vertex[];
  /** The whole clip edge, as a ring. */
  outline(): readonly Vertex[];
}

/** The rings of the part of a polygon that can be seen: the ones left whole first. */
export function clipPolygon(clip: Clip, polygon: readonly (readonly Vertex[])[]): (readonly Vertex[])[] {
  const whole: (readonly Vertex[])[] = [];
  const pieces: Vertex[][] = [];
  for (const ring of polygon) {
    const cut = clip.cut([...ring, ring[0]!]);
    if (!cut.crossed) {
      for (const piece of cut.pieces) whole.push(piece.slice(0, -1));
      continue;
    }
    if (cut.joined) cut.pieces.push([...cut.pieces.pop()!, ...cut.pieces.shift()!]);
    // One at a time: a ring can have more pieces than a call takes arguments.
    for (const piece of cut.pieces) pieces.push(piece);
  }
  const inside = clip.startInside(polygon);
  if (pieces.length > 0) return [...whole, ...rejoin(clip, pieces, inside)];
  return inside ? [...whole, clip.outline()] : whole;
}

/** The part of the way from `a` to `b` that can be seen, as shares of it: `from` is not below `to` where none can. */
type VisiblePart = (a: Vertex, b: Vertex) => readonly [from: number, to: number];

/**
 * Where the way from one corner to the next goes out of what bends outwards all round, or comes in: once where one of the
 * two can be seen, however near the edge it lies, and twice or not at all where neither can.
 */
export const crossingsBy = (visible: Clip['visible'], visiblePart: VisiblePart) => (a: Vertex, b: Vertex): Vertex[] => {
  const [seen, sees] = [visible(a), visible(b)];
  if (seen && sees) return [];
  const [from, to] = visiblePart(a, b);
  const at = (t: number): Vertex => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  if (seen) return [at(to)];
  if (sees) return [at(from)];
  return from < to ? [at(from), at(to)] : [];
};

/**
 * Cuts a line wherever it goes out of sight or comes back. `crossings` gives the places where the edge from
 * one corner to the next does so, in order.
 */
export function cutAt(line: readonly Vertex[], visible: Clip['visible'], crossings: (from: Vertex, to: Vertex) => Vertex[]): Cut {
  const startsSeen = visible(line[0]!);
  const pieces: Vertex[][] = startsSeen ? [[line[0]!]] : [];
  let crossed = false;
  let seen = startsSeen;
  line.slice(1).forEach((vertex, i) => {
    for (const at of crossings(line[i]!, vertex)) {
      crossed = true;
      if (seen) pieces[pieces.length - 1]!.push(at);
      else pieces.push([at]);
      seen = !seen;
    }
    if (seen) pieces[pieces.length - 1]!.push(vertex);
  });
  return { pieces, crossed, joined: startsSeen && seen };
}
