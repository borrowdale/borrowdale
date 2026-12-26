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

/** Room that differs by less than this is the same: far less than the hundredth of a unit that places are written to. */
export const SAME_ROOM = 1e-6;

/** A box in the chart, by its four edges. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The sides of a box, by its edges. */
export const SIDES = ['left', 'right', 'top', 'bottom'] as const satisfies readonly (keyof Rect)[];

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

export const NO_PLOT = 'the plot after its title, legend and labels';
/** What a chart can have no room for, in the words of its error. */
export type NoRoom = typeof NO_PLOT | 'the labels of axes.radius' | `the end labels of ${string}`;

/** As far to each side as the furthest of `reaches`: all of them that the room for a plot depends on. */
export function furthest(reaches: readonly Readonly<Rect>[]): Rect {
  const to = (side: keyof Rect): number => Math.max(0, ...reaches.map((reach) => reach[side]));
  return { left: to('left'), top: to('top'), right: to('right'), bottom: to('bottom') };
}

/**
 * What `fit` makes of a plot whose marks reach as far as the furthest of `reaches`, or an error where it has no
 * room. The error names an option only where a fit shows it to be a cause: the plot has room with that option alone
 * at its least, or has room with every one at its least and none once that option is as given. So that many series
 * cost few fits, only the first option and the first of those that reach furthest to each side are tried. Lowering
 * another alone changes nothing. Another can still leave no room by itself with the rest at their least: that is not
 * looked for, and the error may name none.
 */
export function fitReaches<T extends object>(
  reaches: readonly Reach[], fit: (reach: Readonly<Rect>) => T | NoRoom, width: number, height: number,
): T {
  const reach = furthest(reaches);
  const fitted = fit(reach);
  if (typeof fitted !== 'string') return fitted;
  const fitsLowering = (lowered: (option: ReachOption) => boolean): boolean =>
    typeof fit(furthest(reaches.map((one) => (one.set && lowered(one.set.by) ? one.set.least() : one)))) !== 'string';
  const set = reaches.filter((one) => one.set);
  const longest = (['left', 'top', 'right', 'bottom'] as const).map((side) => set.find((one) => one[side] === reach[side]));
  const tried = [...new Set([set[0], ...longest].flatMap((one) => one?.set?.by ?? []))];
  const asked = tried.find((option) => fitsLowering((other) => other === option))
    ?? (fitsLowering(() => true) ? tried.find((option) => !fitsLowering((other) => other !== option)) : undefined);
  if (asked) fail(asked.path, `is ${asked.units}, which leaves no room for the plot in ${aChart(width, height)}`);
  return failRoom(width, height, fitted);
}

/** Throws when titles, legends and labels have left no room for the plot itself, or for `what`. */
function failRoom(width: number, height: number, what: NoRoom = NO_PLOT): never {
  return fail('', `${aChart(width, height)} leaves no room for ${what}`);
}

/**
 * The size of a chart, or of a figure of several, as a message names it, with the article its width is
 * read with: "a 400 × 300 chart", "an 800 × 600 figure". Either is at most 10,000 wide, so only a width
 * read from eight, eleven or eighteen takes "an".
 */
export function aChart(width: number, height: number, what: 'chart' | 'figure' = 'chart'): string {
  return `${/^(?:8|1[18](?!\d))/.test(String(width)) ? 'an' : 'a'} ${width} × ${height} ${what}`;
}
