// Reading the series of a map: each gives its regions by their ids, and a region stands in one series at most.
import {
  aSeries, checkStyle, color, enumerated, fail, fields, formatValue, list, MAX_NAME, MAX_VALUE, nullable, number, oneOf, readNumberFormat, shortText, show, text,
  unique, type Check, type Fields,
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

/** What a series says of regions, by their index in the map. One it has nothing to say of is not there. */
type ByRegion<T> = ReadonlyMap<number, T>;

/** What a series of each type says. Its `values` are those it puts on the colour axis, `undefined` for one off the axis. */
type Rows = {
  choropleth: { values: ByRegion<number> };
  regions: { values: undefined; members: ReadonlySet<number> };
  bivariate: { values: undefined; pairs: ByRegion<readonly [x: number, y: number]>; x: ValueScale; y: ValueScale; colors: readonly string[] };
  cartogram: { values: ByRegion<number> | undefined; sizes: ByRegion<number>; title: string | undefined; format: (size: number) => string };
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
const size = nullable(number(0, MAX_VALUE, 'or null'));

/** What a map has to know of a type of series. */
interface Kind<K extends MapSeriesType> {
  /** The keys it has besides those of every series. */
  keys: readonly string[];
  /** The types that can stand beside it on a map. */
  beside: readonly MapSeriesType[];
  /** Whether it shows values, so that a region without one is drawn as such. */
  valued: boolean;
  /** Reads its own keys and its rows. `axis` says whether the map has a colour axis. */
  read: (r: Fields, find: Find, rows: ReadRows, axis: boolean) => Rows[K];
}

/** Every type. A `Record`, so one added without its entry fails to compile. */
const KINDS: { [K in MapSeriesType]: Kind<K> } = {
  choropleth: {
    keys: [],
    beside: ['choropleth', 'regions'],
    valued: true,
    read: (_, find, rows) => ({ values: columnOf(rows(valuesOf({ value }, find)), 0) }),
  },
  regions: {
    keys: [],
    beside: ['choropleth', 'regions', 'bivariate'],
    valued: false,
    read: (_, find, rows) => ({ values: undefined, members: new Set(rows(find).filter((region) => region !== undefined)) }),
  },
  bivariate: {
    keys: ['x', 'y', 'colors'],
    beside: ['regions'],
    valued: true,
    read: (r, find, rows) => {
      const [x, y] = [r.required('x', checkValueScale), r.required('y', checkValueScale)];
      const colors = r.optional('colors', list(PAIRS, PAIRS, color)) ?? PAIR_COLORS;
      const given = rows(valuesOf({ x: value, y: value }, find));
      const second = columnOf(given, 1);
      const pairs = new Map([...columnOf(given, 0)].flatMap(([region, across]) => {
        const up = second.get(region);
        return up === undefined ? [] : [[region, [across, up] as const] as const];
      }));
      const both = [...pairs.values()];
      return { values: undefined, pairs, x: x(both.map(([across]) => across)), y: y(both.map(([, up]) => up)), colors };
    },
  },
  cartogram: {
    keys: ['size'],
    // Another series would have the regions at another size.
    beside: [],
    valued: true,
    read: (r, find, rows, axis) => {
      const said = r.optional('size', fields);
      said?.allow(['title', 'format']);
      const title = said?.optional('title', text(MAX_NAME));
      const format = readNumberFormat(said ?? fields('', {}));
      // The first row says whether they have a value to be coloured by.
      let row: ReturnType<typeof valuesOf> | undefined;
      const given = rows((path, raw) => {
        row ??= valuesOf(Array.isArray(raw) && raw.length > 2 ? { size, value } : { size }, find);
        return row(path, raw);
      });
      // Without rows, whose data may be yet to come, a colour axis says that they will have one.
      const colored = given[0] ? given[0][1].length > 1 : axis;
      // With a value beside it, a tooltip has to say which of the two is the size.
      if (given[0] && colored && title === undefined) r.required('size', fields).required('title', text(MAX_NAME));
      return { values: colored ? columnOf(given, 1) : undefined, sizes: columnOf(given, 0), title, format: (amount) => formatValue(amount, format) };
    },
  },
};
const TYPES = Object.keys(KINDS) as MapSeriesType[];

/** A row as read: its region, or undefined for one to leave out, and its values, `null` for none. */
type Row = readonly [region: number | undefined, values: readonly (number | null)[]];

/** The values in one column of `rows`, by their regions. */
const columnOf = (rows: readonly Row[], column: number): ByRegion<number> => new Map(rows.flatMap(([region, values]) => {
  const given = values[column] ?? undefined;
  return region === undefined || given === undefined ? [] : [[region, given]];
}));

/** Reads a row of an id and a value for each of `columns`, by a check of its own. */
function valuesOf(columns: Readonly<Record<string, Check<number | null>>>, find: Find): Check<Row> {
  const [names, checks] = [Object.keys(columns), Object.values(columns)];
  return (path, raw) => {
    if (!Array.isArray(raw) || raw.length !== 1 + names.length) fail(path, `must be an [id, ${names.join(', ')}] array, got ${show(raw)}`);
    return [find(`${path}[0]`, raw[0]), checks.map((check, i) => check(`${path}[${i + 1}]`, raw[i + 1]))];
  };
}

/** The first of `series` that shows values, if one does: on its map, a region without a value is drawn as such. */
export const valuedSeries = (series: readonly CheckedMapSeries[]): CheckedMapSeries | undefined => series.find(({ type }) => KINDS[type].valued);

/** The types that show values, as an error names them. */
export const VALUED_TYPES = enumerated(TYPES.filter((type) => KINDS[type].valued), 'or');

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
    if (base.style.stroke !== undefined) fail(`${path}.style.stroke`, 'is not allowed: outlines are drawn in the style of the map');
    if (known.size === 0) fail('map', `has no region with an id for its series to name: ${globe ? 'say in key which property holds it' : 'give its regions an id'}`);
    // One cast: the reader of `type` gives the rows of that type, which TypeScript cannot follow through a lookup by a union key.
    return { type, ...base, ...KINDS[type].read(s, find, (row) => s.required('data', list(0, MAX_ROWS, row, reserve)), r.has('colorAxis')) } as CheckedMapSeries;
  })) ?? [];
  unique(series.map(({ name }) => name), (i) => `series[${i}].name`);
  return series;
}

function failUnmatched(path: string, given: string, regions: readonly Region[]): never {
  const named = regions.find((region) => region.name === given && region.id !== undefined);
  if (named !== undefined) fail(path, `is ${show(given)}, the name of a region: give its id, ${show(named.id)}`);
  const examples = regions.flatMap((region) => (region.id === undefined ? [] : [show(region.id)])).slice(0, EXAMPLES);
  return fail(path, `is ${show(given)}, which no region has as its id: the map's are such as ${enumerated(examples, 'and')}`);
}
