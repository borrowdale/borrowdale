// Reading the series of a map: each gives its regions by their ids, and a region stands in one series at most.
import {
  checkStyle, color, fail, fields, list, MAX_NAME, MAX_VALUE, nullable, number, oneOf, shortText, show, text, unique, type Check, type Fields,
} from '@borrowdale/charts/internal';
import type { SketchStyle } from '@borrowdale/core';
import type { Region } from './shapes.js';
import { UNMATCHED, type MapSeriesType } from './types.js';

const MAX_SERIES = 100;
// The most rows the series of a map may have in all, those left out included.
const MAX_ROWS = 100_000;
// The longest id a map can have. In a row an id is only looked up, so it is not measured, as text that is drawn is.
const MAX_ID = 1000;
// How many of a map's ids an error gives as examples.
const EXAMPLES = 3;

interface CheckedSeriesBase {
  /** Where it is in the spec, as an error names it. */
  path: string;
  name: string;
  color: string | undefined;
  style: SketchStyle;
}

/** The regions of a series, by their index in the map, and what it says of each. */
type Rows = {
  choropleth: { values: ReadonlyMap<number, number | null> };
  regions: { members: ReadonlySet<number> };
};

/** A series of type `K`, or of one of them. */
export type SeriesOf<K extends MapSeriesType> = { [T in K]: CheckedSeriesBase & { type: T } & Rows[T] }[K];
export type CheckedMapSeries = SeriesOf<MapSeriesType>;

/** The series of `series` that are of `type`. */
export function seriesOf<K extends MapSeriesType>(series: readonly CheckedMapSeries[], type: K): SeriesOf<K>[] {
  return series.filter((entry): entry is Extract<CheckedMapSeries, SeriesOf<K>> => entry.type === type);
}

/** Gives the index of the region whose id stands at `path`, or undefined for a row to leave out. */
type Find = (path: string, id: unknown) => number | undefined;

const value = nullable(number(-MAX_VALUE, MAX_VALUE, 'or null'));

/** How each type reads its rows. A `Record`, so a type added without its reader fails to compile. */
const READERS: { [K in MapSeriesType]: (r: Fields, find: Find, reserve: (count: number) => void) => Rows[K] } = {
  choropleth: (r, find, reserve) => {
    const row: Check<[number | undefined, number | null]> = (path, raw) => {
      if (!Array.isArray(raw) || raw.length !== 2) fail(path, `must be an [id, value] array, got ${show(raw)}`);
      return [find(`${path}[0]`, raw[0]), value(`${path}[1]`, raw[1])];
    };
    const rows = r.required('data', list(0, MAX_ROWS, row, reserve));
    return { values: new Map(rows.flatMap(([region, given]) => (region === undefined ? [] : [[region, given]]))) };
  },
  regions: (r, find, reserve) => ({
    members: new Set(r.required('data', list(0, MAX_ROWS, find, reserve)).filter((region) => region !== undefined)),
  }),
};
const TYPES = Object.keys(READERS) as MapSeriesType[];

/** An id as text: a file that numbers its regions gives `1`, and a table of values may give `'1'`. */
const id: Check<string> = (path, raw) => {
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  if (typeof raw !== 'string') fail(path, `must be a string or a number, got ${show(raw)}`);
  return shortText(MAX_ID)(path, raw);
};

/** Reads `series`, whose ids are those of `regions`. */
export function checkMapSeries(r: Fields, regions: readonly Region[]): CheckedMapSeries[] {
  const known = new Map(regions.flatMap((region, i) => (region.id === undefined ? [] : [[region.id, i]])));
  // Where each region is given, to name it when it is given again.
  const taken = new Map<number, string>();
  let rows = 0;
  const reserve = (count: number): void => {
    rows += count;
    if (rows > MAX_ROWS) fail('series', `hold at least ${rows} rows in all, more than ${MAX_ROWS}`);
  };
  const series = r.optional('series', list(1, MAX_SERIES, (path, raw): CheckedMapSeries => {
    const s = fields(path, raw);
    const type = s.required('type', oneOf(TYPES));
    s.allow(['type', 'name', 'data', 'unmatched', 'color', 'style']);
    const leaveOut = s.optional('unmatched', oneOf(UNMATCHED)) === 'leave-out';
    const find: Find = (at, given) => {
      const name = id(at, given);
      const region = known.get(name);
      if (region === undefined) return leaveOut ? undefined : failUnmatched(at, name, regions);
      const before = taken.get(region);
      if (before !== undefined) fail(at, `is ${show(name)}, as ${before} is: a region takes one row`);
      taken.set(region, at);
      return region;
    };
    const base = {
      path,
      name: s.required('name', text(MAX_NAME)),
      color: s.optional('color', color),
      style: s.optional('style', checkStyle) ?? {},
    };
    if (base.style.stroke !== undefined) fail(`${path}.style.stroke`, 'is not allowed: a border belongs to two regions, and is drawn in the style of the map');
    if (known.size === 0) fail('map', 'has no region with an id for its series to name: say in key which property holds it');
    // One cast: the reader of `type` gives the rows of that type, which TypeScript cannot follow through a lookup by a union key.
    return { type, ...base, ...READERS[type](s, find, reserve) } as CheckedMapSeries;
  })) ?? [];
  unique(series.map(({ name }) => name), (i) => `series[${i}].name`);
  return series;
}

function failUnmatched(path: string, given: string, regions: readonly Region[]): never {
  const named = regions.find((region) => region.name === given && region.id !== undefined);
  if (named !== undefined) fail(path, `is ${show(given)}, the name of a region: give its id, ${show(named.id)}`);
  const ids = regions.flatMap((region) => (region.id === undefined ? [] : [show(region.id)])).slice(0, EXAMPLES);
  const examples = ids.length > 1 ? `${ids.slice(0, -1).join(', ')} and ${ids.at(-1)}` : ids[0];
  return fail(path, `is ${show(given)}, which no region has as its id: the map's are such as ${examples}`);
}
