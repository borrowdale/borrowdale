// Drawing great circles as curves. Ported from d3-geo 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC; see
// THIRD_PARTY_NOTICES.md), returning corners rather than drawing them to a stream, at d3's own precision.
import type { Point } from '@borrowdale/core';
import { atan2, cos } from '@borrowdale/core/math';
import type { Added } from './added.js';
import { asin, EPSILON, RADIANS } from './math.js';
import { dot, plus, unit, vectorOf, type Place, type Vector } from './sphere.js';

// The square of how far a curve may lie from the line drawn for it, in units of the drawing.
const PRECISION = 0.5;
// How often an edge is halved at most.
const MAX_DEPTH = 16;
// An edge longer than 30° on the globe is halved, however straight it looks: it may curve both ways.
const COS_MIN_DISTANCE = cos(30 * RADIANS);

/** A place, where it is drawn, and its vector. */
interface Sample {
  lambda: number;
  vector: Vector;
  point: Point;
}

/**
 * Projects a line of places, or a ring that repeats none, adding places along its great circles wherever
 * the drawing would lie further than about 0.7 units from them.
 */
export function resample(project: (place: Place) => Point, places: readonly Place[], closed: boolean, added: Added): Point[] {
  const sampled = (place: Place): Sample => ({ lambda: place[0], vector: vectorOf(place), point: project(place) });
  const points: Point[] = [];

  function between(from: Sample, to: Sample, depth: number): void {
    const [x0, y0] = from.point;
    const [dx, dy] = [to.point[0] - x0, to.point[1] - y0];
    const d2 = dx * dx + dy * dy;
    if (!(d2 > 4 * PRECISION) || depth === 0) return;
    const sum = plus(from.vector, to.vector, 1);
    const vector = unit(sum);
    // At a pole the longitude does not follow from the vector.
    const lambda = Math.abs(Math.abs(vector[2]) - 1) < EPSILON ? (from.lambda + to.lambda) / 2 : atan2(sum[1], sum[0]);
    const middle: Sample = { lambda, vector, point: project([lambda, asin(vector[2])]) };
    const [dx2, dy2] = [middle.point[0] - x0, middle.point[1] - y0];
    const dz = dy * dx2 - dx * dy2;
    const far = (dz * dz) / d2 > PRECISION;
    const uneven = Math.abs((dx * dx2 + dy * dy2) / d2 - 0.5) > 0.3;
    const long = dot(from.vector, to.vector) < COS_MIN_DISTANCE;
    if (!(far || uneven || long)) return;
    between(from, middle, depth - 1);
    added.take(1);
    points.push(middle.point);
    between(middle, to, depth - 1);
  }

  const first = sampled(places[0]!);
  points.push(first.point);
  let before = first;
  for (const place of places.slice(1)) {
    const sample = sampled(place);
    between(before, sample, MAX_DEPTH);
    points.push(sample.point);
    before = sample;
  }
  if (closed) between(before, first, MAX_DEPTH);
  return points;
}
