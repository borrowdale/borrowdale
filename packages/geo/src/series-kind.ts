// How a map reads a series: what every type of series tells of itself, and what its rows are read with.
import { fail, MAX_VALUE, nullable, number, type Check, type Fields } from '@borrowdale/charts/internal';
import type { ReadPlace } from './place-series.js';
import type { MapLabels, MapSeriesType } from './types.js';
import type { NoWay } from './ways.js';

/** What colours a region, a place or a line, and how large it is: `null` for none. */
export const checkValue = nullable(number(-MAX_VALUE, MAX_VALUE, 'or null'));
export const checkSize = nullable(number(0, MAX_VALUE, 'or null'));

/** Reads the `value` that the rows of a series have all or none of. */
export interface RowValues {
  /** Refuses one in a row whose series has none. Every row is to be told of, in their order. */
  expect: (path: string, row: Fields) => void;
  /** That of a row: `undefined` where the rows have none, and for one of `null`. */
  read: (row: Fields) => number | undefined;
  /**
   * Those of the marks that the rows gave, `undefined` where the rows have none. Without rows, whose data may be yet to
   * come, a colour axis says that they will have one.
   */
  of: (marks: readonly { value: number | undefined }[], axis: boolean) => number[] | undefined;
}

/** What the rows of one series are read with: the first says whether they have a value to be coloured by. */
export function rowValues(): RowValues {
  let valued: boolean | undefined;
  return {
    expect: (path, row) => {
      valued ??= row.has('value');
      if (!valued && row.has('value')) fail(`${path}.value`, 'is not allowed: the first row has none, and either every row has one or none does');
    },
    read: (row) => (valued ? row.required('value', checkValue) ?? undefined : undefined),
    of: (marks, axis) => (valued ?? axis ? marks.flatMap(({ value }) => value ?? []) : undefined),
  };
}

/** What a series says whose rows each give a mark: a place or a line. */
export interface Marked<M> {
  /** The values on the colour axis, `undefined` for a series off it. */
  values: readonly number[] | undefined;
  marks: readonly M[];
  labels: MapLabels;
  /** How wide each of its marks is, `undefined` for a series on the size axis. */
  extent: number | undefined;
}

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
  /** For a series of places, and for the ends of lines. */
  place: ReadPlace;
  rows: ReadRows;
  /** Counts what a row holds besides itself as rows too, before it is read. */
  reserve: (count: number) => void;
  /** For a series of lines. */
  noWay: NoWay;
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
 * When a series with rows `R` is on the size axis: always where its marks have no extent of their own, `undefined` where
 * they always have one. Tied to the rows, so that the two cannot say different things.
 */
type OnSizes<R> = [R] extends [{ extent: infer W }] ? ([W] extends [number] ? undefined : [W] extends [undefined] ? 'always' : `with ${string}`) : undefined;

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
