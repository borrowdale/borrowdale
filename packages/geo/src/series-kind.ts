// How a map reads a series: what every type of series tells of itself, and what its rows are read with.
import { MAX_VALUE, nullable, number, type Check, type Fields } from '@borrowdale/charts/internal';
import type { ReadPlace } from './place-series.js';
import type { MapSeriesType } from './types.js';

/** What colours a region or a place, and how large it is: `null` for none. */
export const checkValue = nullable(number(-MAX_VALUE, MAX_VALUE, 'or null'));
export const checkSize = nullable(number(0, MAX_VALUE, 'or null'));

/** What sizes are, and how they are written. */
export interface Sizes {
  title: string | undefined;
  format: (size: number) => string;
}

/** Gives the index of the region whose id stands at `path`, or undefined for a row to leave out. */
export type Find = (path: string, id: unknown) => number | undefined;

/** Reads `data`, whose rows are what `row` reads. */
export type ReadRows = <T>(row: Check<T>) => T[];

/** What a series is read with. */
export interface Reader {
  /** For a series of regions: a region takes one row, over all of them. */
  find: Find;
  /** For a series of places. */
  place: ReadPlace;
  rows: ReadRows;
  /** Whether the map has a colour axis. */
  axis: boolean;
}

/** When a series of a type is on an axis of its map, as an error says it after the type. */
export type When = 'always' | `with ${string}`;
export const WITH_VALUE = 'with a value in its rows';

/** What of a mark takes the colours of values: what is filled, or lines. */
export type ColoredPart = 'fill' | 'stroke';
export const fills = (): ColoredPart => 'fill';
export const lines = (): ColoredPart => 'stroke';

/**
 * When a series with rows `R` is on the size axis: always where its marks have no width of their own, `undefined` where
 * they always have one. Tied to the rows, so that the two cannot say different things.
 */
type OnSizes<R> = [R] extends [{ symbolSize: infer W }] ? ([W] extends [number] ? undefined : [W] extends [undefined] ? 'always' : `with ${string}`) : undefined;

/** What a map has to know of a type of series, whose rows say `R`. */
export interface Kind<R> {
  /** The keys it has besides those of every series. */
  keys: readonly string[];
  /** The types that can stand beside it on a map, before it or after it. One of the two has to name the other. */
  beside: readonly MapSeriesType[];
  /** Whether it shows values, so that a region without one is drawn as such. */
  valued: boolean;
  /** When it is on the colour axis, and what of it is coloured there: `undefined` for never. */
  colors: { when: When; part: (rows: R) => ColoredPart } | undefined;
  /** When it is on the size axis: `undefined` for never. */
  sizes: OnSizes<R>;
  /** Reads its own keys and its rows. */
  read: (r: Fields, reader: Reader) => R;
}
