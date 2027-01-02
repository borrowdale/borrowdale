// The ways to lay the globe flat. Ported from d3-geo 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC; see
// THIRD_PARTY_NOTICES.md): the same formulas, clipping and limits, without their inverses.
import type { Point } from '@borrowdale/core';
import { cos, log, sin } from '@borrowdale/core/math';
import type { Clip } from './clip.js';
import { clipAntimeridian } from './clip-antimeridian.js';
import { clipCircle } from './clip-circle.js';
import { asin, EPSILON, HALF_PI, PI, RADIANS, tan } from './math.js';
import type { Place } from './sphere.js';

export const PROJECTION_TYPES = [
  'equalEarth', 'naturalEarth', 'equirectangular', 'mercator', 'orthographic', 'azimuthalEqualArea', 'conicEqualArea',
] as const;
export type ProjectionType = (typeof PROJECTION_TYPES)[number];

/** Where a place is on the flat map, y up, for a globe of radius 1 turned so that the map's middle is at 0° N 0° E. */
export type Forward = (place: Place) => Point;

/** One way to lay the globe flat. */
export interface Projection {
  /** Its formula, for a cone through two parallels in radians, which only `conicEqualArea` reads. */
  forward(south: number, north: number): Forward;
  /** What the globe is cut by before it is laid flat. Its `outline` is the edge of the globe on the map. */
  clip: Clip;
  /** The map is cut to the square this far from its middle. */
  reach: number;
  /** Whether it keeps areas in proportion, so that they can stand for values. */
  equalArea: boolean;
  /** Whether its edge is a horizon: a way turns along it before it goes behind the globe, however it gets there. */
  horizon: boolean;
}

// Equal Earth's polynomial: Šavrič, Patterson and Jenny, 2018.
const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
const M = Math.sqrt(3) / 2;

const equalEarth: Forward = ([lambda, phi]) => {
  const l = asin(M * sin(phi));
  const l2 = l * l;
  const l6 = l2 * l2 * l2;
  return [
    (lambda * cos(l)) / (M * (A1 + 3 * A2 * l2 + l6 * (7 * A3 + 9 * A4 * l2))),
    l * (A1 + A2 * l2 + l6 * (A3 + A4 * l2)),
  ];
};

const naturalEarth: Forward = ([lambda, phi]) => {
  const phi2 = phi * phi;
  const phi4 = phi2 * phi2;
  return [
    lambda * (0.8707 - 0.131979 * phi2 + phi4 * (-0.013791 + phi4 * (0.003971 * phi2 - 0.001529 * phi4))),
    phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4))),
  ];
};

// A pole is infinitely far away, so it is drawn as a place a few metres short of it: far beyond the cut.
const MERCATOR_POLE = HALF_PI - EPSILON;

const mercator: Forward = ([lambda, phi]) => [
  lambda,
  log(tan((HALF_PI + Math.max(-MERCATOR_POLE, Math.min(MERCATOR_POLE, phi))) / 2)),
];

const orthographic: Forward = ([lambda, phi]) => [cos(phi) * sin(lambda), sin(phi)];

const azimuthalEqualArea: Forward = ([lambda, phi]) => {
  const cosPhi = cos(phi);
  const k = Math.sqrt(2 / (1 + cos(lambda) * cosPhi));
  return [k * cosPhi * sin(lambda), k * sin(phi)];
};

function conicEqualArea(south: number, north: number): Forward {
  const sinSouth = sin(south);
  // Not 0, which would make a cylinder and no cone: the parallels are not as far from the equator on either side.
  const n = (sinSouth + sin(north)) / 2;
  const c = 1 + sinSouth * (2 * n - sinSouth);
  const middle = Math.sqrt(c) / n;
  return ([lambda, phi]) => {
    const r = Math.sqrt(c - 2 * n * sin(phi)) / n;
    return [r * sin(lambda * n), middle - r * cos(lambda * n)];
  };
}

/** Every projection, by its type. */
export const PROJECTIONS: Readonly<Record<ProjectionType, Projection>> = {
  equalEarth: { forward: () => equalEarth, clip: clipAntimeridian, reach: Infinity, equalArea: true, horizon: false },
  naturalEarth: { forward: () => naturalEarth, clip: clipAntimeridian, reach: Infinity, equalArea: false, horizon: false },
  equirectangular: { forward: () => (place) => [place[0], place[1]], clip: clipAntimeridian, reach: Infinity, equalArea: false, horizon: false },
  // As high as the globe is wide, which cuts it at 85.05113° N and S.
  mercator: { forward: () => mercator, clip: clipAntimeridian, reach: PI, equalArea: false, horizon: false },
  // A millionth of a degree past the horizon, so that a place on it can be seen.
  orthographic: { forward: () => orthographic, clip: clipCircle((90 + EPSILON) * RADIANS), reach: Infinity, equalArea: false, horizon: true },
  // Short of the place opposite the middle, which would be drawn all round the edge.
  azimuthalEqualArea: { forward: () => azimuthalEqualArea, clip: clipCircle((180 - 1e-3) * RADIANS), reach: Infinity, equalArea: true, horizon: false },
  conicEqualArea: { forward: conicEqualArea, clip: clipAntimeridian, reach: Infinity, equalArea: true, horizon: false },
};
