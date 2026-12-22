// Geometry on the globe. Ported from d3-geo 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC; see
// THIRD_PARTY_NOTICES.md): its rotation, its area of a ring and its test of whether a polygon holds a
// place. The rotation has no inverse here, and the test leaves out what only a place at the north pole or
// exactly on an edge needs: the clipping asks it about neither. `sided` is this package's own: it settles what rounding would otherwise decide where a map is cut.
import { atan2, cos, sin } from '@borrowdale/core/math';
import { asin, HALF_PI, PI, QUARTER_PI, TAU } from './math.js';
import { Sum } from './sum.js';

/** A place in radians: longitude, then latitude. */
export type Place = readonly [lambda: number, phi: number];

/** A place as a vector from the middle of the globe, x towards 0° N 0° E and z towards the north pole. */
export type Vector = readonly [x: number, y: number, z: number];

export function vectorOf([lambda, phi]: Place): Vector {
  const cosPhi = cos(phi);
  return [cosPhi * cos(lambda), cosPhi * sin(lambda), sin(phi)];
}

/** The place a vector of length 1 points at. */
export function placeOf([x, y, z]: Vector): Place {
  return [atan2(y, x), asin(z)];
}

export function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vector, b: Vector): Vector {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** `a` + `b` × `k`. */
export function plus(a: Vector, b: Vector, k: number): Vector {
  return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
}

/** The vector at length 1. */
export function unit(v: Vector): Vector {
  const length = Math.sqrt(dot(v, v));
  return [v[0] / length, v[1] / length, v[2] / length];
}

/**
 * Turns the globe by `deltaLambda` about its axis, then by `deltaPhi` and `deltaGamma`, all in radians, as
 * d3's rotateRadians does. The longitudes come back from -π to π.
 */
export function rotation(deltaLambda: number, deltaPhi: number, deltaGamma: number): (lambda: number, phi: number) => Place {
  const spun = (lambda: number): number => {
    const turned = lambda + deltaLambda;
    return Math.abs(turned) > PI ? turned - Math.round(turned / TAU) * TAU : turned;
  };
  // Without a tilt a latitude stays exactly what it is, and so does a longitude at ±180°.
  if (deltaPhi === 0 && deltaGamma === 0) return (lambda, phi) => [spun(lambda), phi];
  const [cosPhi, sinPhi] = [cos(deltaPhi), sin(deltaPhi)];
  const [cosGamma, sinGamma] = [cos(deltaGamma), sin(deltaGamma)];
  return (lambda, phi) => {
    const [x, y, z] = vectorOf([spun(lambda), phi]);
    const k = z * cosPhi + x * sinPhi;
    return [atan2(y * cosGamma - k * sinGamma, x * cosPhi - z * sinPhi), asin(k * cosGamma + y * sinGamma)];
  };
}

/**
 * Half the area between the south pole and the edge from one place to the next, by Cagnoli's theorem
 * (Todhunter, Spherical Trigonometry, 1871, §103): above 0 where the edge runs east. The places are given
 * by the sine and cosine of half their distance from the pole.
 */
function halfSweep(sin0: number, cos0: number, sin1: number, cos1: number, deltaLambda: number): number {
  const k = sin0 * sin1;
  return atan2(k * sin(deltaLambda), cos0 * cos1 + k * cos(deltaLambda));
}

/** The longitudes from one place to the next, the short way round. */
function shortWay(deltaLambda: number): number {
  return Math.abs(deltaLambda) > PI ? deltaLambda - Math.sign(deltaLambda) * TAU : deltaLambda;
}

/** What a ring encloses, going round it once along great circles. */
export interface Sweep {
  /**
   * The area between the ring and the south pole, in steradians: the whole globe is 4π. Of a ring that does
   * not run round the globe it is the area inside, above 0 where the ring runs clockwise, north up.
   */
  area: number;
  /** Whether it runs once round the globe, with a pole on either side: 1 eastwards, -1 westwards, else 0. */
  turns: number;
}

export function sweepOf(ring: readonly Place[]): Sweep {
  const area = new Sum();
  let round = 0;
  const halfAngle = (phi: number): number => phi / 2 + QUARTER_PI;
  const [start, startPhi] = ring[ring.length - 1]!;
  let [lambda0, sin0, cos0] = [start, sin(halfAngle(startPhi)), cos(halfAngle(startPhi))];
  for (const [lambda1, phi1] of ring) {
    const [sin1, cos1] = [sin(halfAngle(phi1)), cos(halfAngle(phi1))];
    area.add(halfSweep(sin0, cos0, sin1, cos1, lambda1 - lambda0));
    round += shortWay(lambda1 - lambda0);
    [lambda0, sin0, cos0] = [lambda1, sin1, cos1];
  }
  return { area: area.value() * 2, turns: Math.round(round / TAU) };
}

// An area nearer to 0 than this, in steradians, is 0 but for rounding.
export const MIN_AREA = 2e-12;

/**
 * Whether the polygon holds the south pole: it does when it runs round it eastwards, or does not run round
 * it and has an area below 0. Its rings are as `polygonContains` has them.
 */
export function holdsSouthPole(polygon: readonly (readonly Place[])[]): boolean {
  const sweeps = polygon.map(sweepOf);
  const turns = sweeps.reduce((sum, sweep) => sum + sweep.turns, 0);
  return turns > 0 || (turns === 0 && sweeps.reduce((sum, { area }) => sum + area, 0) < -MIN_AREA);
}

/**
 * Whether the polygon holds the place, which is not at the north pole. Its rings are in radians, from -π to
 * π; it lies to the right of each, so that a ring wound the other way holds the rest of the globe.
 */
export function polygonContains(polygon: readonly (readonly Place[])[], [lambda, phi]: Place): boolean {
  const normal: Vector = [sin(lambda), -cos(lambda), 0];
  // Along the meridian from the south pole to the place, each edge crossed changes sides.
  let inside = holdsSouthPole(polygon);
  for (const ring of polygon) {
    let place0 = ring[ring.length - 1]!;
    for (const place1 of ring) {
      // Whether the edge crosses the place's meridian, and then whether it does so south of the place.
      const delta = place1[0] - place0[0];
      const across = Math.abs(delta) > PI;
      if (across !== ((place0[0] >= lambda) !== (place1[0] >= lambda))) {
        const edge = unit(cross(vectorOf(place0), vectorOf(place1)));
        const crossing = unit(cross(normal, edge));
        const latitude = (across !== (delta >= 0) ? -1 : 1) * asin(crossing[2]);
        if (phi > latitude) inside = !inside;
      }
      place0 = place1;
    }
  }
  return inside;
}

// How near two places are one but for the rounding of a turn, in radians: a hundredth of a millimetre on the
// ground.
const ROUNDING = 1e-12;

const atSide = (lambda: number): boolean => PI - Math.abs(lambda) < ROUNDING;
const inMiddle = (lambda: number): boolean => Math.abs(lambda) < ROUNDING;
const atPole = (phi: number): boolean => HALF_PI - Math.abs(phi) < ROUNDING;

/** The side of the map a longitude is on: 180° E or W. */
export const sideOf = (lambda: number): number => (lambda > 0 ? PI : -PI);

/**
 * Turned places, in order, with each that lies on the antimeridian put on the side of it that the one before
 * is on. Rounding alone would choose, and a line along the antimeridian would jump from one side of the map
 * to the other and back. With a `tilt`, a place turned to a pole gets the longitude of the one before too:
 * without one the poles keep theirs, which a flat map draws apart. The first places go by the first one after
 * them that is on neither. The middle meridian, which runs on over a pole along the antimeridian, has no side:
 * after it a place goes by the next one that has, round to the start again.
 */
export function sided(places: readonly Place[], tilt: boolean): Place[] {
  const unsure = ([lambda, phi]: Place): boolean => atSide(lambda) || (tilt && atPole(phi));
  const tells = (place: Place): boolean => !unsure(place) && !inMiddle(place[0]);
  // The side each place tells, or else the next one that does.
  const sides: number[] = [];
  let side = sideOf((places.find(tells) ?? places[0]!)[0]);
  for (let i = places.length - 1; i >= 0; i--) {
    if (tells(places[i]!)) side = sideOf(places[i]![0]);
    sides[i] = side;
  }
  let [before] = places.find((place) => !unsure(place)) ?? places[0]!;
  return places.map(([lambda, phi], i) => {
    if (tilt && atPole(phi)) lambda = before;
    else if (atSide(lambda)) lambda = inMiddle(before) ? sides[i]! : sideOf(before);
    before = lambda;
    return [lambda, phi];
  });
}

/** Whether two places are one, on either side of the antimeridian too. */
export function samePlace(a: Place, b: Place): boolean {
  const apart = Math.abs(a[0] - b[0]);
  return Math.abs(a[1] - b[1]) < ROUNDING && (apart < ROUNDING || TAU - apart < ROUNDING);
}
