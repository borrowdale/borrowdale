// Joining the pieces of a clipped polygon along the edge they were clipped by, by Greiner and Hormann's
// algorithm. After d3-geo 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md), whose
// linked lists of crossings are pairs here. Crossings at one place are told apart by what they are, entering
// or leaving, and by their order. d3 moves one of them aside, or takes a piece whose ends meet for a ring that
// was never cut, and then can lose the rest of an area, or draw all of the globe but the area.
import type { Clip, Vertex } from './clip.js';
import { EPSILON } from './math.js';

/** One end of a piece, where the polygon crosses the clip edge. */
interface End {
  at: Vertex;
  /** Its piece, from this end to the other. */
  piece: readonly Vertex[];
  /** Whether the polygon comes in here, rather than goes out. */
  enters: boolean;
}

/** A stretch of the clip edge inside the polygon, from one end to another, by their numbers. */
interface Stretch {
  to: number;
  corners: readonly Vertex[];
}

/**
 * The rings the pieces make: each piece in turn, then along the clip edge to the next. `startInside` says
 * whether the polygon holds the place the edge starts from.
 */
export function rejoin(clip: Clip, pieces: readonly (readonly Vertex[])[], startInside: boolean): Vertex[][] {
  // Two to a piece, one after the other, so that the other end of `i` is `i ^ 1`.
  const ends = pieces.flatMap((piece): End[] => [
    { at: piece[0]!, piece, enters: true },
    { at: piece[piece.length - 1]!, piece: [...piece].reverse(), enters: false },
  ]);
  const stretches = stretchesOf(clip, ends, startInside);
  const rings: Vertex[][] = [];
  const joined = new Set<number>();
  for (const first of ends.keys()) {
    if (joined.has(first)) continue;
    const ring: Vertex[] = [];
    let end = first;
    do {
      // A piece met at its end is one of a polygon that crosses itself, and is followed backwards. It may have
      // more corners than a call takes arguments.
      for (const vertex of ends[end]!.piece) ring.push(vertex);
      const { to, corners } = stretches[end ^ 1]!;
      ring.push(...corners);
      joined.add(end).add(end ^ 1);
      end = to;
    } while (end !== first);
    rings.push(ring);
  }
  return rings;
}

/** For each end, by its number, the stretch of the clip edge that joins it to another. */
function stretchesOf(clip: Clip, ends: readonly End[], startInside: boolean): Stretch[] {
  const edge = ends.map((_, i) => i).sort((a, b) => clip.order(ends[a]!.at, ends[b]!.at));
  for (let i = 0; i + 1 < edge.length; i++) {
    // The edge comes into the polygon where a piece leaves it: of two crossings at one place, there first.
    const inside = startInside !== (i % 2 === 1);
    const [a, b] = [ends[edge[i]!]!, ends[edge[i + 1]!]!];
    if (a.enters !== inside && b.enters === inside && Math.abs(clip.order(a.at, b.at)) < EPSILON) {
      [edge[i], edge[i + 1]] = [edge[i + 1]!, edge[i]!];
    }
  }
  const stretches: Stretch[] = [];
  // Every other stretch is inside the polygon, and one of them runs past the start of the edge when that is.
  for (let i = startInside ? 1 : 0; i < edge.length; i += 2) {
    const [from, to] = [edge[i]!, edge[(i + 1) % edge.length]!];
    const corners = clip.along(ends[from]!.at, ends[to]!.at, i + 1 === edge.length);
    stretches[from] = { to, corners };
    stretches[to] = { to: from, corners: [...corners].reverse() };
  }
  return stretches;
}
