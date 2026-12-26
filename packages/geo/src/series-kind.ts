// How a map reads a series: what every type of series tells of itself, and what its rows are read with.
import type { Check, Fields } from '@borrowdale/charts/internal';
import type { MapSeriesType } from './types.js';

/** Gives the index of the region whose id stands at `path`, or undefined for a row to leave out. */
export type Find = (path: string, id: unknown) => number | undefined;

/** Reads `data`, whose rows are what `row` reads. */
export type ReadRows = <T>(row: Check<T>) => T[];

/** What a series is read with. */
export interface Reader {
  find: Find;
  rows: ReadRows;
  /** Whether the map has a colour axis. */
  axis: boolean;
}

/** What a map has to know of a type of series, whose rows say `R`. */
export interface Kind<R> {
  /** The keys it has besides those of every series. */
  keys: readonly string[];
  /** The types that can stand beside it on a map, before it or after it. One of the two has to name the other. */
  beside: readonly MapSeriesType[];
  /** Whether it shows values, so that a region without one is drawn as such. */
  valued: boolean;
  /** Reads its own keys and its rows. */
  read: (r: Fields, reader: Reader) => R;
}
