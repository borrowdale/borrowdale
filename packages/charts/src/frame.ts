import type { Shape } from '@borrowdale/core';
import { fail } from './read.js';

/** Space around the whole chart. */
export const PAD = 8;
/** Space between a label and what it labels, and between parts of the chart. */
export const GAP = 6;
/** The share of each band's step left as a gap between bands. */
export const BAND_PADDING = 0.2;
/** The length of a tick mark. */
export const TICK = 5;

/** A box in the chart, by its four edges. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A circle, by its centre and radius: a Venn diagram's sets, a packed hierarchy's nodes. */
export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** A rectangle shape filling `rect`. */
export function rectangle({ left, top, right, bottom }: Rect): Shape {
  return { kind: 'rectangle', x: left, y: top, width: right - left, height: bottom - top };
}

/** An option that sets how far marks reach: its place in the spec, and its value. */
export interface ReachOption {
  path: string;
  units: number;
}

/** How far marks reach past the points of their values to each side. */
export type Reach = Readonly<Rect> & {
  /** The option that sets it, where the spec gives one, and how far they reach with that at its least. */
  readonly set?: { readonly by: ReachOption; readonly least: () => Readonly<Rect> } | undefined;
};

/** The reach of marks that reach as far to every side. */
export function evenly(units: number): Reach {
  return { left: units, top: units, right: units, bottom: units };
}

/** Whether `rect` is large enough to draw a plot in. */
export function hasRoom({ left, top, right, bottom }: Rect): boolean {
  return right - left >= 1 && bottom - top >= 1;
}

/** Fails unless `rect` has room for a plot. */
export function assertRoom(rect: Rect, width: number, height: number): void {
  if (!hasRoom(rect)) failRoom(width, height);
}

/** Throws when titles, legends and labels have left no room for the plot itself. */
export function failRoom(width: number, height: number): never {
  return fail('', `${aChart(width, height)} leaves no room for the plot after its title, legend and labels`);
}

/**
 * A chart's size as a message names it, with the article its width is read with: "a 400 × 300
 * chart", "an 800 × 600 chart". A chart is at most 10,000 wide, so only a width read from eight,
 * eleven or eighteen takes "an".
 */
export function aChart(width: number, height: number): string {
  return `${/^(?:8|1[18](?!\d))/.test(String(width)) ? 'an' : 'a'} ${width} × ${height} chart`;
}
