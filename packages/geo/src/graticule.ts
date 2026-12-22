// Lines of longitude and latitude. Ported from d3-geo 3.1.2's graticule (Copyright 2010-2026 Mike Bostock,
// ISC; see THIRD_PARTY_NOTICES.md), with a place every 2° along the parallels, as `straightened` adds them,
// where d3 has one every 2.5°. d3 also draws a meridian twice where steps come to just under 90°.
import { Added } from './added.js';
import { EPSILON } from './math.js';
import type { LonLat, Path } from './shapes.js';
import { straightened } from './straight.js';

// The meridians every 90° run to the poles, and the others stop short of them, where they would crowd. Both a
// hair away from a round latitude: at a pole a meridian has no direction, and the parallel at 80° is drawn.
const POLE = 90 - EPSILON;
const SHORT = 80 + EPSILON;

/**
 * A meridian every `stepLongitude` degrees and a parallel every `stepLatitude`, counted from 0°, as paths:
 * the meridians every 90° and the equator first, which are always there. The steps are above 0, and their
 * least is the caller's to set: the number of lines grows as they shrink.
 */
export function graticule(stepLongitude: number, stepLatitude: number): Path[] {
  return [
    ...multiples(90, -180, 180).map((longitude) => meridian(longitude, POLE)),
    parallel(0),
    ...multiples(stepLongitude, -180, 180).filter((longitude) => !atQuarter(longitude)).map((longitude) => meridian(longitude, SHORT)),
    ...multiples(stepLatitude, -SHORT, SHORT).filter((latitude) => latitude !== 0).map(parallel),
  ];
}

/** The multiples of `step` from `from` up to, but not including, `to`. */
function multiples(step: number, from: number, to: number): number[] {
  const first = Math.ceil(from / step);
  return Array.from({ length: Math.ceil(to / step) - first }, (_, i) => (first + i) * step);
}

/** Whether a longitude is a multiple of 90° but for the rounding of its steps, on either side of it. */
const atQuarter = (longitude: number): boolean => Math.abs(longitude - 90 * Math.round(longitude / 90)) < EPSILON;

// With a place in between: from one pole to the other a great circle could run along any meridian.
const meridian = (longitude: number, end: number): LonLat[] => [[longitude, -end], [longitude, 90 - end], [longitude, end]];

const parallel = (latitude: number): LonLat[] => straightened([[-180, latitude], [180, latitude]], false, new Added());
