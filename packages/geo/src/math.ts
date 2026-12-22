// The constants and the trigonometry of the projections. Ported from d3-geo 3.1.2 (Copyright 2010-2026
// Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md), and built from the stroke engine's own functions, so that a map
// comes out the same in every JavaScript engine: d3 calls Math's, which may differ in the last bits.
import { atan2, cos, sin } from '@borrowdale/core/math';

export const PI = Math.PI;
export const HALF_PI = PI / 2;
export const QUARTER_PI = PI / 4;
export const TAU = PI * 2;
/** Degrees to radians. */
export const RADIANS = PI / 180;
/**
 * How near two values count as one: d3's own tolerance, for angles in radians or degrees, sines, areas in
 * steradians and coordinates on the drawing alike.
 */
export const EPSILON = 1e-6;

/** The arc sine, of the nearer end of -1 to 1 where rounding has taken `x` past it. */
export function asin(x: number): number {
  const sine = Math.max(-1, Math.min(1, x));
  return atan2(sine, Math.sqrt((1 - sine) * (1 + sine)));
}

export function atan(x: number): number {
  return atan2(x, 1);
}

export function tan(x: number): number {
  return sin(x) / cos(x);
}
