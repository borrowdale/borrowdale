// Clipping by a circle on the globe about its middle, for the projections that show it from one side.
// Ported from d3-geo 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md), returning
// lists rather than drawing to a stream, and for a circle of 90° or more only, as the projections here
// need. Whether a line passes through the hidden cap is worked out from the vectors to its ends, where d3
// compares longitudes and latitudes.
import { atan2, cos, sin } from '@borrowdale/core/math';
import { cutAt, type Clip, type Vertex } from './clip.js';
import { EPSILON, RADIANS, TAU } from './math.js';
import { cross, dot, placeOf, plus, polygonContains, vectorOf, type Vector } from './sphere.js';

// How far apart the corners along the circle are.
const STEP = 2 * RADIANS;
// The angle the clip edge starts from. No edge of a file runs through just there, as one may through the
// circle's north, south, east or west, where rounding would say whether it crosses first or last.
const START = 1;

/** Clips by the circle at `radius` radians from 0° N 0° E, from 90° up to 180°. */
export function clipCircle(radius: number): Clip {
  const cosRadius = cos(radius);
  const sinRadius = sin(radius);
  // What a half of the globe hides is as large as what it shows, so a line between two places it shows
  // does not pass through it.
  const half = cosRadius > -EPSILON;

  const visible = ([lambda, phi]: Vertex): boolean => cos(lambda) * cos(phi) > cosRadius;

  /** Where the edge from one place to the next goes into the hidden cap or comes out of it. */
  function edgeCrossings(from: Vertex, to: Vertex): Vertex[] {
    const [seen, sees] = [visible(from), visible(to)];
    if (seen !== sees) return [sees ? crossings(to, from).places[0] : crossings(from, to).places[0]];
    if (!sees || half) return [];
    const { places: [end, start], misses } = crossings(to, from);
    return !misses && between(to, end, from) ? [start, end] : [];
  }

  /**
   * Where the great circle through `a` and `b` crosses the clip circle, first the place where it comes out of
   * the hidden cap when going from `b` to `a`. When it misses the circle, or only grazes it by rounding, both
   * are the place nearest to it.
   */
  function crossings(a: Vertex, b: Vertex): { places: readonly [Vertex, Vertex]; misses: boolean } {
    // The two circles lie in the planes p.x = cos(radius) and p · normal = 0, which meet in the line
    // middle + t × direction.
    const normal = cross(vectorOf(a), vectorOf(b));
    const direction: Vector = [0, -normal[2], normal[1]];
    const steepness = dot(direction, direction);
    // The same place twice has no great circle through it.
    if (steepness === 0) return { places: [a, b], misses: true };
    const middle = plus([(cosRadius * dot(normal, normal)) / steepness, 0, 0], normal, (-cosRadius * normal[0]) / steepness);
    // Its places at length 1 are on the globe.
    const w = dot(middle, direction);
    const t2 = w * w - steepness * (dot(middle, middle) - 1);
    const t = Math.sqrt(Math.max(0, t2));
    const at = (along: number): Vertex => placeOf(plus(middle, direction, (along - w) / steepness));
    return { places: [at(-t), at(t)], misses: t2 < 0 };
  }

  /** The place at an angle on the circle, which runs from west to south. */
  const placeAt = (t: number): Vertex => placeOf([cosRadius, -sinRadius * cos(t), -sinRadius * sin(t)]);

  /** The corners along the circle from the angle `t0` to `t1`, every 2°. */
  function arc(t0: number, t1: number): Vertex[] {
    const corners: Vertex[] = [];
    for (let t = t0; t > t1; t -= STEP) corners.push(placeAt(t));
    return corners;
  }

  /** The angle of a place on the circle, as `arc` counts it. */
  function angleOf(vertex: Vertex): number {
    const [, y, z] = vectorOf(vertex);
    return (atan2(-z, -y) + TAU - EPSILON) % TAU;
  }

  /** How far along the clip edge a place on it is, from its start. */
  const distanceAlong = (vertex: Vertex): number => (START + TAU - angleOf(vertex)) % TAU;

  return {
    visible,
    cut: (line) => cutAt(line, visible, edgeCrossings),
    startInside: (polygon) => polygonContains(polygon, placeAt(START)),
    order: (a, b) => distanceAlong(a) - distanceAlong(b),
    along(from, to, pastStart) {
      const turned = distanceAlong(to) - distanceAlong(from) + (pastStart ? TAU : 0);
      return arc(angleOf(from), angleOf(from) - turned);
    },
    // Once round, from where d3 starts. It ends half a step short, not to give the first corner twice.
    outline: () => arc(radius + TAU, radius + STEP / 2),
  };
}

/** Whether `b`, on the great circle through `a` and `c`, lies between them, the short way. */
function between(a: Vertex, b: Vertex, c: Vertex): boolean {
  const [va, vb, vc] = [vectorOf(a), vectorOf(b), vectorOf(c)];
  const normal = cross(va, vc);
  return dot(cross(va, vb), normal) >= 0 && dot(cross(vb, vc), normal) >= 0;
}
