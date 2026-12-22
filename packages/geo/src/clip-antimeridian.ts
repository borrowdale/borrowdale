// Cutting the globe along the antimeridian, for the projections that lay all of it flat. Ported from d3-geo
// 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md), returning the pieces of a line
// rather than drawing them to a stream.
import { cos, sin } from '@borrowdale/core/math';
import type { Clip, Cut, Vertex } from './clip.js';
import { atan, EPSILON, HALF_PI, PI } from './math.js';
import { holdsSouthPole, sideOf } from './sphere.js';

/** Everything can be seen, but a line that crosses the antimeridian leaves on one side and returns on the other. */
export const clipAntimeridian: Clip = {
  visible: () => true,
  cut,
  startInside: holdsSouthPole,
  order: (a, b) => distanceAlong(a) - distanceAlong(b),
  along,
  outline: () => [[-PI, HALF_PI], [0, HALF_PI], [PI, HALF_PI], [PI, 0], [PI, -HALF_PI], [0, -HALF_PI], [-PI, -HALF_PI], [-PI, 0]],
};

/**
 * How far along the edge a place on it is, from the south pole: north on the west side, over the top of the map,
 * which counts for 1, and back south on the east side.
 */
function distanceAlong([lambda, phi]: Vertex): number {
  return lambda < 0 ? HALF_PI + phi : HALF_PI + PI + 1 - phi;
}

function cut(line: readonly Vertex[]): Cut {
  let [lambda0, phi0] = line[0]!;
  let piece: Vertex[] = [[lambda0, phi0]];
  const pieces = [piece];
  for (const [lambda1, phi1] of line.slice(1)) {
    const [side0, side1] = [sideOf(lambda0), sideOf(lambda1)];
    const apart = Math.abs(lambda1 - lambda0);
    if (Math.abs(apart - PI) < EPSILON) {
      // The line runs over a pole. Rounding says on which side of it, here as in `sweepOf`.
      const pole = phi0 + phi1 > 0 ? HALF_PI : -HALF_PI;
      piece.push([lambda0, pole]);
      if (apart > PI) {
        piece.push([side0, pole]);
        piece = [[side1, pole]];
        pieces.push(piece);
      }
      piece.push([lambda1, pole]);
    } else if (side0 !== side1 && apart >= PI) {
      const phi = latitudeAtSide(offSide(lambda0), phi0, offSide(lambda1), phi1);
      piece.push([side0, phi]);
      piece = [[side1, phi]];
      pieces.push(piece);
    }
    piece.push([lambda1, phi1]);
    [lambda0, phi0] = [lambda1, phi1];
  }
  return { pieces, crossed: pieces.length > 1, joined: true };
}

/** A longitude moved off the side of the map, where it would leave no crossing to work out. */
function offSide(lambda: number): number {
  const side = sideOf(lambda);
  return Math.abs(lambda - side) < EPSILON ? lambda - side * EPSILON : lambda;
}

/** The latitude at which the great circle from one place to another crosses the antimeridian. */
function latitudeAtSide(lambda0: number, phi0: number, lambda1: number, phi1: number): number {
  const [cosPhi0, cosPhi1] = [cos(phi0), cos(phi1)];
  return atan((sin(phi0) * cosPhi1 * sin(lambda1) - sin(phi1) * cosPhi0 * sin(lambda0)) / (cosPhi0 * cosPhi1 * sin(lambda0 - lambda1)));
}

function along(from: Vertex, to: Vertex): Vertex[] {
  // A line is cut on both sides at once, so the next crossing is on the same side or over a pole from it.
  const side = sideOf(from[0]);
  if (side === sideOf(to[0])) return [];
  const pole = -side / 2;
  return [[side, pole], [0, pole], [-side, pole]];
}
