// Reading the series of a map: what every one has, which can share a map, and the rest by the reader of its type. A region
// stands in one series at most.
import {
  aSeries, checkStyle, color, enumerated, fail, fields, list, MAX_NAME, oneOf, shortText, show, text, unique, type Check, type Fields,
} from '@borrowdale/charts/internal';
import type { SketchStyle } from '@borrowdale/core';
import { REGION_KINDS, type RegionRows } from './region-series.js';
import type { Find, Kind } from './series-kind.js';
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

type Rows = RegionRows;

/** A series of type `K`, or of one of them. */
export type SeriesOf<K extends MapSeriesType> = { [T in K]: CheckedSeriesBase & { type: T } & Rows[T] }[K];
export type CheckedMapSeries = SeriesOf<MapSeriesType>;

/** The series of `series` that are of `type`. */
export function seriesOf<K extends MapSeriesType>(series: readonly CheckedMapSeries[], type: K): SeriesOf<K>[] {
  return series.filter((entry): entry is Extract<CheckedMapSeries, SeriesOf<K>> => entry.type === type);
}

/** Every type. A `Record`, so one added without its entry fails to compile. */
const KINDS: { [K in MapSeriesType]: Kind<Rows[K]> } = REGION_KINDS;
const TYPES = Object.keys(KINDS) as MapSeriesType[];

const canShare = (a: MapSeriesType, b: MapSeriesType): boolean => KINDS[a].beside.includes(b) || KINDS[b].beside.includes(a);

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
    const other = above.find((entry) => !canShare(type, entry.type));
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
    return { type, ...base, ...KINDS[type].read(s, { find, rows: (row) => s.required('data', list(0, MAX_ROWS, row, reserve)), axis: r.has('colorAxis') }) } as CheckedMapSeries;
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
