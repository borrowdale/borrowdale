// Reading the series of a map: each gives its regions by their ids, and a region stands in one series at most.
import {
  aSeries, checkStyle, color, fail, fields, list, MAX_NAME, MAX_VALUE, nullable, number, oneOf, shortText, show, text, unique, type Check, type Fields,
} from '@borrowdale/charts/internal';
import type { SketchStyle } from '@borrowdale/core';
import { checkValueScale, PAIR_COLORS, PAIRS, type ValueScale } from './bivariate.js';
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
  /** `null` for a region without one of its two values, or both. */
  bivariate: { pairs: ReadonlyMap<number, readonly [x: number, y: number] | null>; x: ValueScale; y: ValueScale; colors: readonly string[] };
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

/** Reads `data`, whose rows are what `row` reads. */
type ReadRows = <T>(row: Check<T>) => T[];

const value = nullable(number(-MAX_VALUE, MAX_VALUE, 'or null'));

/** What a map has to know of a type of series. */
interface Kind<K extends MapSeriesType> {
  /** The keys it has besides those of every series. */
  keys: readonly string[];
  /** The types that can stand beside it on a map. */
  beside: readonly MapSeriesType[];
  /** Whether it shows values, so that a region without one is drawn as such. */
  valued: boolean;
  read: (r: Fields, find: Find, rows: ReadRows) => Rows[K];
}

/** Every type. A `Record`, so one added without its entry fails to compile. */
const KINDS: { [K in MapSeriesType]: Kind<K> } = {
  choropleth: {
    keys: [],
    beside: ['choropleth', 'regions'],
    valued: true,
    read: (_, find, rows) => ({ values: new Map(rows(valuesOf(['value'], find)).flatMap(([region, [given]]) => (region === undefined ? [] : [[region, given!]]))) }),
  },
  regions: {
    keys: [],
    beside: ['choropleth', 'regions', 'bivariate'],
    valued: false,
    read: (_, find, rows) => ({ members: new Set(rows(find).filter((region) => region !== undefined)) }),
  },
  bivariate: {
    keys: ['x', 'y', 'colors'],
    beside: ['regions'],
    valued: true,
    read: (r, find, rows) => {
      const [x, y] = [r.required('x', checkValueScale), r.required('y', checkValueScale)];
      const colors = r.optional('colors', list(PAIRS, PAIRS, color)) ?? PAIR_COLORS;
      const pairs = new Map(rows(valuesOf(['x', 'y'], find)).flatMap(([region, given]) => {
        const [across, up] = given as [number | null, number | null];
        return region === undefined ? [] : [[region, across === null || up === null ? null : [across, up] as const] as const];
      }));
      const both = [...pairs.values()].filter((pair) => pair !== null);
      return { pairs, x: x(both.map(([across]) => across)), y: y(both.map(([, up]) => up)), colors };
    },
  },
};
const TYPES = Object.keys(KINDS) as MapSeriesType[];

/** A row of an id and a value for each of `names`, `null` for none: the region, or undefined for a row to leave out, and the values. */
function valuesOf(names: readonly string[], find: Find): Check<[region: number | undefined, values: (number | null)[]]> {
  return (path, raw) => {
    if (!Array.isArray(raw) || raw.length !== 1 + names.length) fail(path, `must be an [id, ${names.join(', ')}] array, got ${show(raw)}`);
    return [find(`${path}[0]`, raw[0]), names.map((_, i) => value(`${path}[${i + 1}]`, raw[i + 1]))];
  };
}

/** The first of `series` that shows values, if one does: on its map, a region without a value is drawn as such. */
export const valuedSeries = (series: readonly CheckedMapSeries[]): CheckedMapSeries | undefined => series.find(({ type }) => KINDS[type].valued);

/** The types that show values, as an error names them. */
export const VALUED_TYPES = TYPES.filter((type) => KINDS[type].valued).join(' or ');

/** An id as text: a file that numbers its regions gives `1`, and a table of values may give `'1'`. */
const id: Check<string> = (path, raw) => {
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  if (typeof raw !== 'string') fail(path, `must be a string or a number, got ${show(raw)}`);
  return shortText(MAX_ID)(path, raw);
};

/** Reads `series`, whose ids are those of `regions`, on the `globe` or on a plan. */
export function checkMapSeries(r: Fields, regions: readonly Region[], globe: boolean): CheckedMapSeries[] {
  const known = new Map(regions.flatMap((region, i) => (region.id === undefined ? [] : [[region.id, i]])));
  // Where each region is given, to name it when it is given again.
  const taken = new Map<number, string>();
  let rows = 0;
  const reserve = (count: number): void => {
    rows += count;
    if (rows > MAX_ROWS) fail('series', `hold at least ${rows} rows in all, more than ${MAX_ROWS}`);
  };
  const above: { path: string; type: MapSeriesType }[] = [];
  const series = r.optional('series', list(1, MAX_SERIES, (path, raw): CheckedMapSeries => {
    const s = fields(path, raw);
    const type = s.required('type', oneOf(TYPES));
    // Told before anything else about it: no other correction would let it stand there.
    const other = above.find((entry) => !KINDS[type].beside.includes(entry.type));
    if (other) fail(path, `is ${aSeries(type)}, which cannot share a map with ${other.path}, ${aSeries(other.type)}`);
    above.push({ path, type });
    s.allow(['type', 'name', 'data', 'unmatched', 'color', 'style', ...KINDS[type].keys]);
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
    if (known.size === 0) fail('map', `has no region with an id for its series to name: ${globe ? 'say in key which property holds it' : 'give its regions an id'}`);
    // One cast: the reader of `type` gives the rows of that type, which TypeScript cannot follow through a lookup by a union key.
    return { type, ...base, ...KINDS[type].read(s, find, (row) => s.required('data', list(0, MAX_ROWS, row, reserve))) } as CheckedMapSeries;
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
