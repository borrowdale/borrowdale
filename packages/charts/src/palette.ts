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

/**
 * The palette's colours as text on white, in the same order: each mixed towards black, as little as
 * reaches a contrast of 4.5:1, the least WCAG asks of text, its hue kept; the blue already reaches it.
 * A word cloud writes its words in them, and they carry no hatching, so it tells only these seven apart.
 */
const TEXT_COLORS = ['#9e6d00', '#3c7da2', '#008763', '#0072b2', '#c35600', '#a46186', '#7f7923'];
/** How many entries a word cloud tells apart: its words show their colour alone. */
export const TEXT_PAIRS = TEXT_COLORS.length;

/** Colours taken in turn, then again at each next hachure angle. */
export interface Palette {
  colors: readonly string[];
  angles: readonly number[];
}
/** The palette marks are drawn in. */
const PALETTE: Palette = { colors: COLORS, angles: ANGLES };
/**
 * The palette words are written in: the colours for text, at one angle, which only legend swatches
 * show.
 */
export const TEXT_PALETTE: Palette = { colors: TEXT_COLORS, angles: [ANGLES[0]!] };

/** The colour of axes, ticks and text. */
export const INK = '#333';
/** The colour of gridlines. */
export const GRID = '#c8c8c8';
/**
 * The fill of a bar that stands for no series' colour, such as a bar of parallel sets after the first
 * dimension: pale and solid, so the bar reads as one and the whole of it takes the pointer, where an
 * outline alone takes it on its stroke only.
 */
export const BAR_FILL = '#f0f0f0';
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
 * pair of `palette`. Throws rather than hand out a palette pair twice, which would make two entries
 * look the same; an entry's own colour is the caller's choice and is not checked against the others.
 */
export function paints(entries: readonly { color: string | undefined; path: string }[], palette: Palette = PALETTE): Paint[] {
  const { colors, angles } = palette;
  const pairs = colors.length * angles.length;
  let next = 0;
  return entries.map(({ color, path }) => {
    if (color !== undefined) {
      return ownPaint(color);
    }
    if (next >= pairs) {
      fail(path, `needs a color: the ${pairs} colour and hatching pairs of the palette are used up`);
    }
    const paint = { color: colors[next % colors.length]!, hachureAngle: angles[Math.floor(next / colors.length)]! };
    next++;
    return paint;
  });
}

/**
 * The paint of words for a name whose marks have `paint`, a pair of the palette, so that both have one hue: the
 * colour for text in the same place. Words show no hatching, so only the first round of colours has one: past it
 * the entry at `path` needs a colour of its own.
 */
export function wordPaint(paint: Paint, path: string): Paint {
  const { colors, angles: [angle] } = TEXT_PALETTE;
  const color = paint.hachureAngle === angle ? colors[COLORS.indexOf(paint.color)] : undefined;
  return { color: color ?? fail(path, `needs a color: words show no hatching, and the ${TEXT_PAIRS} colours for them are used up`), hachureAngle: angle! };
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
 * differ by fill, and secondary and reference lines by dash. A count cell is drawn by its count
 * instead (`countDensity`).
 */
export type Role = 'rise' | 'fall' | 'secondary' | 'reference';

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

/** The fill of a shape with `role`. */
export function roleFill(role: Role | undefined, paint: Paint): SketchStyle {
  if (role === 'fall') return { stroke: paint.color, fill: paint.color, fillStyle: 'solid' };
  return hatched(paint);
}

/**
 * The hachure that shows a count cell's count, by its share of the largest count, 0 to 1. It says what
 * the cell holds, so it is drawn over the chart's and the series' styles: a `fillStyle` or `hachureGap`
 * there does not replace it.
 */
export function countDensity(weight: number): SketchStyle {
  return { fillStyle: 'hachure', hachureGap: Math.min(SPARSE_GAP, DENSE_GAP / weight) };
}
