// The ways that lines take from place to place: over the globe the shortest, on a plan a straight line. Each leg can be
// pushed to its right by a share of its length, its middle the most, so that the way there and the way back part.
import type { Point } from '@borrowdale/core';
import { atan2, cos, sin } from '@borrowdale/core/math';
import { EPSILON, PI, RADIANS } from './math.js';
import { extentOf } from './rings.js';
import type { LonLat, Region } from './shapes.js';
import { cross, dot, placeOf, plus, unit, vectorOf, type Place } from './sphere.js';

// How near to being opposite each other two places have no shortest way between them: what rounding leaves of its
// direction is all there is of it.
const OPPOSITE = 0.01 * RADIANS;
// How far apart two places of a plan have to be, as a share of its longer side.
const APART = 1e-6;
// How finely a bent leg is drawn: its curve lies within a tenth of a unit of its chords.
const FINENESS = 10;
// How long the chords of a leg over the globe are at most, in units of the drawing: drawn by hand, longer ones show where
// they meet. None needs to be shorter than so many radians, however far the map is magnified: there a leg looks straight.
const CHORD = 12;
const SHORTEST = RADIANS;

/** How far apart two places are on the globe, in radians. Either product alone is blunt at one end of the range. */
export function angleBetween(a: Place, b: Place): number {
  const [from, to] = [vectorOf(a), vectorOf(b)];
  const across = cross(from, to);
  return atan2(Math.sqrt(dot(across, across)), dot(from, to));
}

/** Tells why there is no way from one place to another: `undefined` where there is one. */
export type NoWay = (from: LonLat, to: LonLat) => 'same' | 'opposite' | undefined;

/** What tells it of two places of a map of `regions`, on the `globe` or on a plan. */
export function noWayOn(regions: readonly Region[], globe: boolean): NoWay {
  if (globe) {
    const radians = ([longitude, latitude]: LonLat): Place => [longitude * RADIANS, latitude * RADIANS];
    return (a, b) => {
      const angle = angleBetween(radians(a), radians(b));
      return angle < EPSILON ? 'same' : PI - angle < OPPOSITE ? 'opposite' : undefined;
    };
  }
  // Measured when it is first asked for: most plans have no lines.
  let least: number | undefined;
  const leastApart = (): number => {
    const { left, top, right, bottom } = extentOf(regions.flatMap(({ areas }) => areas.flat()));
    return APART * Math.max(right - left, bottom - top);
  };
  return ([x0, y0], [x1, y1]) => (Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) < (least ??= leastApart()) ? 'same' : undefined);
}

/** The way through `stops`: each of them, and what `leg` gives between one and the next. */
export const wayThrough = <T>(stops: readonly T[], leg: (from: T, to: T) => readonly T[]): T[] =>
  stops.flatMap((stop, i) => (i === 0 ? [stop] : [...leg(stops[i - 1]!, stop), stop]));

/** How far the share `t` of a leg is pushed aside, as a share of its length. */
const pushed = (bend: number, t: number): number => bend * 4 * t * (1 - t);

/**
 * The bend of a leg so long on the drawing that carries a line so wide: all of it, or as much as leaves the line room on
 * the inside. The radius of the curve where it is tightest is an eighth of the length over the bend, and is the width of
 * the line at least: at half of that its inner side would come to a point, and below fold over itself.
 */
const bentFor = (bend: number, length: number, width: number): number => Math.sign(bend) * Math.min(Math.abs(bend), length / (8 * width));

/**
 * How many chords a bend needs in a leg so long on the drawing: one where there is none. A length past the largest number,
 * or of a leg that ends there, needs more than any map can have, or it would be counted as `NaN`, which is past no limit.
 */
const chordsOf = (bend: number, length: number): number =>
  (Number.isFinite(length) ? Math.max(1, Math.ceil(Math.sqrt(FINENESS * Math.abs(bend) * length))) : Infinity);

/** The shares of a leg at which its chords meet, without its ends. */
const jointsOf = (chords: number): number[] => Array.from({ length: chords - 1 }, (_, i) => (i + 1) / chords);

/**
 * The places between two on the globe that a leg runs through: on the great circle from one to the other, or pushed to
 * the right of it, as far as a line so wide can be. `scale` says how many units of the drawing a radian takes, and
 * `count` is told how many places there are before they are made.
 */
export function legOnGlobe(a: Place, b: Place, wanted: number, width: number, scale: number, count: (places: number) => void): Place[] {
  const angle = angleBetween(a, b);
  const bend = bentFor(wanted, scale * angle, width);
  const chords = Math.max(chordsOf(bend, scale * angle), Math.ceil(Math.min((scale * angle) / CHORD, angle / SHORTEST)));
  count(chords - 1);
  const from = vectorOf(a);
  // To the left of the way, and the way itself as it leaves the first place.
  const left = unit(cross(from, vectorOf(b)));
  const ahead = cross(left, from);
  return jointsOf(chords).map((t) => {
    const aside = angle * pushed(bend, t);
    const on = plus(plus([0, 0, 0], from, cos(angle * t)), ahead, sin(angle * t));
    return placeOf(unit(plus(plus([0, 0, 0], on, cos(aside)), left, -sin(aside))));
  });
}

/** The points between two of a plan on the drawing, y down, that a leg of a line so wide runs through: none where it is not bent. */
export function legOnPlan([x0, y0]: Point, [x1, y1]: Point, wanted: number, width: number, count: (points: number) => void): Point[] {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const length = Math.sqrt(dx * dx + dy * dy);
  const bend = bentFor(wanted, length, width);
  const chords = chordsOf(bend, length);
  count(chords - 1);
  return jointsOf(chords).map((t) => {
    const aside = pushed(bend, t);
    return [x0 + dx * t - dy * aside, y0 + dy * t + dx * aside];
  });
}
