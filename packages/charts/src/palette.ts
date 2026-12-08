import type { Point, SketchStyle } from '@borrowdale/core';
import { thickness } from './polygon.js';
import { fail } from './read.js';

// The Okabe–Ito colours, which stay distinct with the common forms of colour blindness (black left
// out: it is the colour of the axes), with yellow last because it is faint on white. Once all seven
// are used they come round again with the next hachure angle, so no two entries look the same.
const COLORS = ['#e69f00', '#56b4e9', '#009e73', '#0072b2', '#d55e00', '#cc79a7', '#f0e442'];
const ANGLES = [-41, 49, -11, 79];
/** How many entries the palette tells apart, each by its colour and hatching. */
export const PALETTE_PAIRS = COLORS.length * ANGLES.length;

/** The colour of axes, ticks and text. */
export const INK = '#333';
/** The colour of gridlines. */
export const GRID = '#c8c8c8';
/** The stroke width of lines, area edges and radar outlines. */
export const LINE_WIDTH = 2;
/** The stroke width of gridlines and spokes. */
export const GRID_WIDTH = 0.5;

export interface Paint {
  color: string;
  hachureAngle: number;
}

/**
 * A colour and hachure angle for each entry, in order: its own colour when it has one, else the next
 * pair of the palette. Throws rather than hand out a palette pair twice, which would make two entries
 * look the same; an entry's own colour is the caller's choice and is not checked against the others.
 */
export function paints(entries: readonly { color: string | undefined; path: string }[]): Paint[] {
  let next = 0;
  return entries.map(({ color, path }) => {
    if (color !== undefined) {
      return ownPaint(color);
    }
    if (next >= PALETTE_PAIRS) {
      fail(path, `needs a color: the ${PALETTE_PAIRS} colour and hatching pairs of the palette are used up`);
    }
    const paint = { color: COLORS[next % COLORS.length]!, hachureAngle: ANGLES[Math.floor(next / COLORS.length)]! };
    next++;
    return paint;
  });
}

/** The default gap between hachure lines: four widths of the default 1-unit stroke. */
const HACHURE_GAP = 4;

/**
 * Whether a polygon is thick enough to show its hachure: at least the default gap between the lines.
 * A style's own `hachureGap` or `strokeWidth` is not considered. A thinner one is outlined instead.
 */
export function hatchable(polygon: readonly Point[]): boolean {
  return hatchableWidth(thickness(polygon));
}

/** Whether a band or ribbon this many units wide is thick enough to show its hachure, as `hatchable` asks. */
export function hatchableWidth(width: number): boolean {
  return width >= HACHURE_GAP;
}

/** The paint of an entry with its own colour: the colour, hatched at the palette's first angle. */
export function ownPaint(color: string): Paint {
  return { color, hachureAngle: ANGLES[0]! };
}

/** A shape filled with hachure lines and outlined in the paint's colour. */
export function hatched({ color, hachureAngle }: Paint): SketchStyle {
  return { stroke: color, fill: color, fillStyle: 'hachure', hachureAngle };
}

/** As `hatched`, with half as many lines: for flows between marks, which then stand out from them. */
export function hatchedLightly(paint: Paint): SketchStyle {
  return { ...hatched(paint), hachureGap: 2 * HACHURE_GAP };
}

/**
 * What a computed statistical mark stands for. Every role is painted from its series' own paint,
 * or the axis ink, so a role never depends on a colour of its own: rising and falling candles
 * differ by fill, secondary and reference lines by dash, and counts by hachure density.
 */
export type Role = 'rise' | 'fall' | 'secondary' | 'reference' | 'count';

const ROLE_DASH = [6, 4];
// A count cell's hachure gap is DENSE_GAP over its share of the largest count, so the ink in a cell
// grows in proportion to its count. The sparsest cells stop at SPARSE_GAP and keep a few lines.
const DENSE_GAP = 2;
const SPARSE_GAP = 16;

/** The outline of a line or hollow shape with `role`. */
export function roleStroke(role: Role | undefined, paint: Paint): SketchStyle {
  if (role === 'reference') return { stroke: INK, strokeWidth: 1, strokeLineDash: ROLE_DASH };
  if (role === 'secondary') return { stroke: paint.color, strokeWidth: LINE_WIDTH, strokeLineDash: ROLE_DASH };
  return { stroke: paint.color, strokeWidth: LINE_WIDTH };
}

/** The fill of a shape with `role`; `weight` is a count cell's share of the largest count, 0 to 1. */
export function roleFill(role: Role | undefined, paint: Paint, weight = 1): SketchStyle {
  if (role === 'fall') return { stroke: paint.color, fill: paint.color, fillStyle: 'solid' };
  if (role === 'count') return { ...hatched(paint), ...countDensity(weight) };
  return hatched(paint);
}

/**
 * The hachure that shows a count cell's count. It says what the cell holds, so it is drawn over the
 * chart's and the series' styles: a `fillStyle` or `hachureGap` there does not replace it.
 */
export function countDensity(weight: number): SketchStyle {
  return { fillStyle: 'hachure', hachureGap: Math.min(SPARSE_GAP, DENSE_GAP / weight) };
}
